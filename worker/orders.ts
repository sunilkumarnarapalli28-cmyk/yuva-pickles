import { sheetConfigured, type Env } from './env'
import { resolveDelivery } from './delivery'
import { cleanText, fail, json, readJson, sameOrigin, sha256Hex } from './http'
import { sheetCall } from './sheets'
import { getRazorpayTestCredentials } from './razorpay-test'
import { enrollNewRazorpayLiveOrders, razorpayLiveAvailability } from './razorpay-live'
import { buildOrder, INDIA_REFERENCE_PATTERN, itemsSummary, ORDER_TRACKING_TOKEN_PATTERN, type IndiaOrderStatus } from '../lib/orders'
import { priceItems } from '../lib/order-pricing'
import { indianMobile } from '../lib/phone'
import { deliveryServices, isDeliveryService } from '../lib/shipping'
import { isPincode, validateIndiaDetails, type IndiaDetails } from '../lib/validation'

interface SavedIndiaOrder {
  duplicate: boolean
  trackingSaved?: boolean
  existing?: {
    deliveryCharge: number | null
    total: number | null
    status: string
  }
}

function readPrivateIndiaOrder(env: Env, reference: string, trackingTokenHash: string) {
  return sheetCall<{ found: boolean; order?: IndiaOrderStatus }>(env, 'getIndiaOrderStatus', { reference, trackingTokenHash })
}

export async function handleIndiaOrderStatus(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request)) return fail('Not allowed.', 403)
  const body = await readJson(request, 2048)
  const reference = body?.reference
  const trackingToken = body?.trackingToken
  if (typeof reference !== 'string' || !INDIA_REFERENCE_PATTERN.test(reference) ||
      typeof trackingToken !== 'string' || !ORDER_TRACKING_TOKEN_PATTERN.test(trackingToken)) {
    return fail('Order not found.', 404)
  }

  const saved = await readPrivateIndiaOrder(env, reference, await sha256Hex(trackingToken))
  if (!saved.ok) return fail('Order status is temporarily unavailable.', 502)
  if (!saved.data.found || !saved.data.order) return fail('Order not found.', 404)

  return json({
    ok: true,
    tracking: saved.data.order,
    razorpayTest: Boolean(getRazorpayTestCredentials(request, env)),
    razorpayLive: razorpayLiveAvailability(request, env, reference, saved.data.order.razorpayLive === true),
  })
}

function checkoutDelivery(request: Request, env: Env, pin: string, totals: Parameters<typeof resolveDelivery>[2], service?: Parameters<typeof resolveDelivery>[3]) {
  if (getRazorpayTestCredentials(request, env)) {
    return Promise.resolve({ charge: service === 'express' ? null : 60, source: 'manual' as const })
  }
  return resolveDelivery(env, pin, totals, service)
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
      checkoutDelivery(request, env, pin, priced.totals, 'surface'),
      checkoutDelivery(request, env, pin, priced.totals, 'express'),
    ])

    return json({
      ok: true,
      ...surface,
      options: { surface, express },
    })
  }

  const quote = await checkoutDelivery(request, env, pin, priced.totals)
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
  if (!INDIA_REFERENCE_PATTERN.test(reference)) return fail('Invalid order reference.')

  const trackingToken = body.trackingToken
  if (trackingToken !== undefined &&
      (typeof trackingToken !== 'string' || !ORDER_TRACKING_TOKEN_PATTERN.test(trackingToken))) {
    return fail('Invalid private order token.')
  }
  const trackingTokenHash = typeof trackingToken === 'string' ? await sha256Hex(trackingToken) : undefined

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

  const quote = await checkoutDelivery(request, env, details.postal.trim(), priced.totals, service)

  const expressUnavailable = service === 'express' && quote.charge === null
  if (trackingTokenHash && (expressUnavailable || quote.charge !== expected)) {
    const tracked = await readPrivateIndiaOrder(env, reference, trackingTokenHash)
    if (tracked.ok && tracked.data.found && tracked.data.order) {
      const savedOrder = tracked.data.order
      const order = buildOrder({
        region: 'india', customer: { ...details, phone, country: 'India' }, lines: priced.lines,
        totals: priced.totals, deliveryCharge: savedOrder.deliveryCharge, deliveryService: service, reference,
      })
      return json({ ok: true, duplicate: true, trackingSaved: true, order: { ...order, subtotal: savedOrder.subtotal, total: savedOrder.total, status: savedOrder.status } })
    }
  }

  if (expressUnavailable) {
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
  let action = trackingTokenHash ? 'createTrackedIndiaOrder' : 'createIndiaOrder'
  if (getRazorpayTestCredentials(request, env)) action = 'createRazorpayTestIndiaOrder'
  else if (trackingTokenHash && enrollNewRazorpayLiveOrders(request, env)) action = 'createRazorpayLiveIndiaOrder'
  const saved = await sheetCall<SavedIndiaOrder>(env, action, {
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
      trackingTokenHash,
      whatsappConsent: body.whatsappConsent === true,
    },
  })

  if (!saved.ok) {
    if (saved.error === 'The order reference is already in use.') {
      return fail('This order reference is already in use. Please try again.', 409, { code: 'reference_conflict' })
    }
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

  return json({ ok: true, duplicate: saved.data.duplicate, trackingSaved: saved.data.trackingSaved === true, order })
}
