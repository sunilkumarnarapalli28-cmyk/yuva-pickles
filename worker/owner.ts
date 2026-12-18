import { delhiveryConfigured, sheetConfigured, type Env } from './env'
import { dispatch, buildMessage, type DispatchResult, type Sendable } from './dispatch'
import { cleanText, fail, isHttpsUrl, isOwner, json, readJson, sameOrigin } from './http'
import { sheetCall, type NotificationLogRow, type OrderSummaryRow, type SheetOrder } from './sheets'

const REFERENCE = /^YUVA-(IN|INTL)-\d{6}-[A-Z0-9]{4,8}$/
const EVENTS: Sendable[] = ['delivery-confirmed', 'international-quote', 'expected-arrival']

const parseReference = (value: unknown): string | null => {
  const ref = typeof value === 'string' ? value.trim().toUpperCase() : ''
  return REFERENCE.test(ref) ? ref : null
}

const parseCharge = (value: unknown): number | null =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 100_000 ? (value as number) : null

async function loadOrder(env: Env, reference: string) {
  return sheetCall<{ found: boolean; order?: SheetOrder }>(env, 'getOrder', { reference })
}

async function notifyAndRecord(env: Env, event: Sendable, order: SheetOrder): Promise<DispatchResult> {
  return dispatch(env, event, order)
}

/** All /api/owner/* routes. Everything here requires the owner token. */
export async function handleOwner(request: Request, env: Env, path: string): Promise<Response> {
  if (!(await isOwner(request, env))) return fail('Owner access only.', 401)
  const method = request.method
  if (method !== 'GET' && !sameOrigin(request)) return fail('Not allowed.', 403)
  const url = new URL(request.url)

  if (path === '/api/owner/status' && method === 'GET') {
    const wa = Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID)
    return json({
      ok: true,
      sheet: sheetConfigured(env),
      delhivery: delhiveryConfigured(env),
      whatsapp: wa,
      sms: Boolean(env.MSG91_AUTH_KEY),
      siteUrl: Boolean(env.SITE_URL),
    })
  }

  if (!sheetConfigured(env)) return fail('The order Sheet is not connected yet.', 503)

  if (path === '/api/owner/orders' && method === 'GET') {
    const res = await sheetCall<{ orders: OrderSummaryRow[] }>(env, 'listOrders', { limit: 40 })
    return res.ok ? json({ ok: true, orders: res.data.orders }) : fail(res.error, 502)
  }

  if (path === '/api/owner/order' && method === 'GET') {
    const reference = parseReference(url.searchParams.get('ref'))
    if (!reference) return fail('Enter a valid order reference.')
    const res = await loadOrder(env, reference)
    if (!res.ok) return fail(res.error, 502)
    if (!res.data.found || !res.data.order) return fail('No order with that reference.', 404)
    const log = await sheetCall<{ rows: NotificationLogRow[] }>(env, 'listNotifications', { reference })
    return json({ ok: true, order: res.data.order, notifications: log.ok ? log.data.rows : [] })
  }

  if (method !== 'POST') return fail('Not found.', 404)
  const body = await readJson(request)
  if (!body) return fail('Invalid request.')
  const reference = parseReference(body.reference)
  if (!reference) return fail('Enter a valid order reference.')

  /** Saves values to the Sheet, then (optionally) sends the matching customer message. */
  const save = async (fields: Record<string, unknown>, event: Sendable | null, send: boolean) => {
    const updated = await sheetCall<{ found: boolean; order?: SheetOrder }>(env, 'updateOrder', { reference, fields })
    if (!updated.ok) return fail(updated.error, 502)
    if (!updated.data.found || !updated.data.order) return fail('No order with that reference.', 404)
    if (!event || !send) return json({ ok: true, order: updated.data.order, notification: null })
    const result = await notifyAndRecord(env, event, updated.data.order)
    if (event === 'international-quote' && (result.state === 'sent' || result.state === 'partial')) {
      await sheetCall(env, 'updateOrder', { reference, fields: { status: 'Quote sent' } })
    }
    return json({ ok: true, order: updated.data.order, notification: result })
  }

  if (path === '/api/owner/delivery-charge') {
    const charge = parseCharge(body.deliveryCharge)
    if (charge === null) return fail('Enter the delivery charge in whole rupees.')
    const current = await loadOrder(env, reference)
    if (!current.ok) return fail(current.error, 502)
    if (!current.data.found || current.data.order?.region !== 'india') return fail('That is not an India order.', 404)
    const status = ['Order requested', 'Delivery charge pending', 'Awaiting payment'].includes(current.data.order.status)
      ? { status: 'Awaiting payment' }
      : {}
    return save({ deliveryCharge: charge, ...status }, 'delivery-confirmed', body.send === true)
  }

  if (path === '/api/owner/international-quote') {
    const charge = parseCharge(body.cargoCharge)
    const link = cleanText(body.paymentLink, 500)
    if (charge === null) return fail('Enter the cargo charge in whole rupees.')
    if (!isHttpsUrl(link)) return fail('Payment link must start with https://')
    return save({ cargoCharge: charge, paymentLink: link }, 'international-quote', body.send === true)
  }

  if (path === '/api/owner/delivery-update') {
    const arrival = cleanText(body.expectedArrival, 60)
    const tracking = cleanText(body.trackingUrl, 300)
    if (arrival.length < 3) return fail('Enter the expected arrival date.')
    if (tracking && !isHttpsUrl(tracking)) return fail('Tracking link must start with https://')
    return save({ expectedArrival: arrival, trackingUrl: tracking }, 'expected-arrival', body.send === true)
  }

  if (path === '/api/owner/retry') {
    const event = EVENTS.find((e) => e === body.event)
    if (!event) return fail('Unknown message type.')
    const current = await loadOrder(env, reference)
    if (!current.ok) return fail(current.error, 502)
    if (!current.data.found || !current.data.order) return fail('No order with that reference.', 404)
    const built = buildMessage(env, event, current.data.order)
    if ('error' in built) return fail(built.error, 422)
    const result = await notifyAndRecord(env, event, current.data.order)
    return json({ ok: true, order: current.data.order, notification: result })
  }

  return fail('Not found.', 404)
}
