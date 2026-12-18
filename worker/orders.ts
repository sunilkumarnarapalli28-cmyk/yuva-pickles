import type { Env } from './env'
import { sheetConfigured } from './env'
import { resolveDelivery } from './delivery'
import { cleanText, fail, json, readJson, sameOrigin } from './http'
import { sheetCall } from './sheets'
import { buildOrder, itemsSummary } from '../lib/orders'
import { priceItems } from '../lib/order-pricing'
import { indianMobile } from '../lib/phone'
import { isPincode, validateIndiaDetails, type IndiaDetails } from '../lib/validation'

const INDIA_REFERENCE = /^YUVA-IN-\d{6}-[A-Z0-9]{4,8}$/

/** POST /api/shipping-rate: what delivery would cost for this cart and PIN code. */
export async function handleShippingRate(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request)) return fail('Not allowed.', 403)
  const body = await readJson(request)
  if (!body) return fail('Invalid request.')
  const pin = cleanText(body.pin, 6)
  if (!isPincode(pin)) return fail('Enter a valid 6-digit PIN code.')
  const priced = priceItems(body.items)
  if (!priced.ok) return fail(priced.error)
  const quote = await resolveDelivery(env, pin, priced.totals)
  return json({ ok: true, charge: quote.charge, source: quote.source })
}

function readDetails(raw: unknown): IndiaDetails | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  return {
    name: cleanText(c.name, 80),
    phone: cleanText(c.phone, 20),
    email: cleanText(c.email, 120),
    address: cleanText(c.address, 300),
    city: cleanText(c.city, 80),
    state: cleanText(c.state, 60),
    postal: cleanText(c.postal, 6),
  }
}

/**
 * POST /api/orders: saves one India order to the private Sheet.
 * Prices and delivery are computed here. The browser only sends what the customer chose.
 * Sending the same reference again never creates a second row.
 */
export async function handleCreateOrder(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request)) return fail('Not allowed.', 403)
  if (!sheetConfigured(env)) return fail('Online ordering is not switched on yet.', 503, { code: 'not_configured' })

  const body = await readJson(request)
  if (!body) return fail('Invalid request.')

  const reference = typeof body.reference === 'string' ? body.reference : ''
  if (!INDIA_REFERENCE.test(reference)) return fail('Invalid order reference.')

  const details = readDetails(body.customer)
  if (!details) return fail('Invalid delivery details.')
  const errors = validateIndiaDetails(details)
  if (Object.keys(errors).length) return fail('Please check your delivery details.', 422, { fields: errors })
  const phone = indianMobile(details.phone) as string

  const priced = priceItems(body.items)
  if (!priced.ok) return fail(priced.error, 422)

  const expected = body.expectedDelivery
  if (expected !== null && !(Number.isInteger(expected) && (expected as number) >= 0 && (expected as number) <= 20_000)) {
    return fail('Invalid delivery amount.')
  }

  const quote = await resolveDelivery(env, details.postal.trim(), priced.totals)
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
    reference,
  })

  const saved = await sheetCall<{ duplicate: boolean; existing?: { deliveryCharge: number | null; total: number | null; status: string } }>(
    env,
    'createIndiaOrder',
    {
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
        items: itemsSummary(order),
        subtotal: order.subtotal,
        deliveryCharge: order.deliveryCharge,
        status: order.status,
      },
    },
  )
  if (!saved.ok) {
    console.error('createIndiaOrder failed', saved.error)
    return fail('We could not save your order. Nothing was sent. Please try again in a moment.', 502, { code: 'sheet_failed' })
  }

  if (saved.data.duplicate && saved.data.existing) {
    const ex = saved.data.existing
    order.deliveryCharge = ex.deliveryCharge
    order.total = ex.total ?? (ex.deliveryCharge === null ? null : order.subtotal + ex.deliveryCharge)
    order.status = ex.status || order.status
  }
  return json({ ok: true, duplicate: saved.data.duplicate, order })
}
