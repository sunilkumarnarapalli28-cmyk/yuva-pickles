import { sheetConfigured, type Env } from './env'
import { resolveDelivery } from './delivery'
import { cleanText, fail, json, readJson, sameOrigin } from './http'
import { sheetCall } from './sheets'
import { buildOrder, itemsSummary } from '../lib/orders'
import { priceItems } from '../lib/order-pricing'
import { indianMobile } from '../lib/phone'
import { deliveryServices, isDeliveryService } from '../lib/shipping'
import { isPincode, validateIndiaDetails, type IndiaDetails } from '../lib/validation'

const INDIA_REFERENCE = /^YUVA-IN-\d{6}-[A-Z0-9]{4,8}$/

interface SavedIndiaOrder {
  duplicate: boolean
  existing?: {
    deliveryCharge: number | null
    total: number | null
    status: string
  }
}

/** POST /api/shipping-rate */
export async function handleShippingRate(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request)) return fail('Not allowed.', 403)

  const body = await readJson(request)
  if (!body) return fail('Invalid request.')

  const pin = cleanText(body.pin, 6)
  if (!isPincode(pin)) return fail('Enter a valid 6-digit PIN code.')

  const priced = priceItems(body.items)
  if (!priced.ok) return fail(priced.error)

  if (body.includeOptions === true) {
    const [surface, express] = await Promise.all([
      resolveDelivery(env, pin, priced.totals, 'surface'),
      resolveDelivery(env, pin, priced.totals, 'express'),
    ])

    return json({
      ok: true,
      ...surface,
      options: { surface, express },
    })
  }

  const quote = await resolveDelivery(env, pin, priced.totals)
  return json({ ok: true, charge: quote.charge, source: quote.source })
}

function readDetails(raw: unknown): IndiaDetails | null {
  if (!raw || typeof raw !== 'object') return null

  const customer = raw as Record<string, unknown>
  return {
    name: cleanText(customer.name, 80),
    phone: cleanText(customer.phone, 20),
    email: cleanText(customer.email, 120),
    address: cleanText(customer.address, 300),
    city: cleanText(customer.city, 80),
    state: cleanText(customer.state, 60),
    postal: cleanText(customer.postal, 6),
  }
}

/** POST /api/orders. The Worker prices the cart and checks the selected service before saving. */
export async function handleCreateOrder(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request)) return fail('Not allowed.', 403)
  if (!sheetConfigured(env)) {
    return fail('Online ordering is not switched on yet.', 503, { code: 'not_configured' })
  }

  const body = await readJson(request)
  if (!body) return fail('Invalid request.')

  const reference = typeof body.reference === 'string' ? body.reference : ''
  if (!INDIA_REFERENCE.test(reference)) return fail('Invalid order reference.')

  const details = readDetails(body.customer)
  if (!details) return fail('Invalid delivery details.')

  const errors = validateIndiaDetails(details)
  if (Object.keys(errors).length) {
    return fail('Please check your delivery details.', 422, { fields: errors })
  }
  const phone = indianMobile(details.phone) as string

  const priced = priceItems(body.items)
  if (!priced.ok) return fail(priced.error, 422)

  const expected = body.expectedDelivery
  if (
    expected !== null &&
    (typeof expected !== 'number' || !Number.isInteger(expected) || expected < 0 || expected > 20_000)
  ) {
    return fail('Invalid delivery amount.')
  }

  const service = body.deliveryService
  if (service !== undefined && !isDeliveryService(service)) {
    return fail('Choose a valid delivery service.')
  }

  const quote = await resolveDelivery(env, details.postal.trim(), priced.totals, service)

  if (service === 'express' && quote.charge === null) {
    return fail('Express Shipping is unavailable for this order. Please choose Surface Shipping.', 409, {
      code: 'quote_changed',
      charge: null,
    })
  }

  if (quote.charge !== expected) {
    return fail('The delivery charge changed. Please review your total and place the order again.', 409, {
      code: 'quote_changed',
      charge: quote.charge,
    })
  }

  const order = buildOrder({
    region: 'india',
    customer: { ...details, phone, country: 'India' },
    lines: priced.lines,
    totals: priced.totals,
    deliveryCharge: quote.charge,
    deliveryService: service,
    reference,
  })

  const items = itemsSummary(order)
  const saved = await sheetCall<SavedIndiaOrder>(env, 'createIndiaOrder', {
    order: {
      reference: order.reference,
      createdAt: order.createdAt,
      name: details.name.trim(),
      phone,
      email: details.email.trim(),
      address: details.address.trim(),
      city: details.city.trim(),
      state: details.state,
      postal: details.postal.trim(),
      items: service ? `Delivery: ${deliveryServices[service]}. ${items}` : items,
      subtotal: order.subtotal,
      deliveryCharge: order.deliveryCharge,
      status: order.status,
    },
  })

  if (!saved.ok) {
    console.error('createIndiaOrder failed', saved.error)
    return fail('We could not confirm your order. Please try again in a moment.', 502, {
      code: 'sheet_failed',
    })
  }

  if (saved.data.duplicate && saved.data.existing) {
    const existing = saved.data.existing
    order.deliveryCharge = existing.deliveryCharge
    order.total = existing.total ??
      (existing.deliveryCharge === null ? null : order.subtotal + existing.deliveryCharge)
    order.status = existing.status || order.status
  }

  return json({ ok: true, duplicate: saved.data.duplicate, order })
}