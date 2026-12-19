import { delhiveryConfigured, sheetConfigured, type Env } from './env'
import { buildMessage, dispatch, type Sendable } from './dispatch'
import { cleanText, fail, isHttpsUrl, isOwner, json, readJson, sameOrigin } from './http'
import { sheetCall, type NotificationLogRow, type OrderSummaryRow, type SheetOrder } from './sheets'

const REFERENCE = /^YUVA-(IN|INTL)-\d{6}-[A-Z0-9]{4,8}$/
const EVENTS: Sendable[] = ['international-quote', 'expected-arrival']

function parseReference(value: unknown): string | null {
  const reference = typeof value === 'string' ? value.trim().toUpperCase() : ''
  return REFERENCE.test(reference) ? reference : null
}

function parseCharge(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 100_000) {
    return null
  }

  return value
}

function loadOrder(env: Env, reference: string) {
  return sheetCall<{ found: boolean; order?: SheetOrder }>(env, 'getOrder', { reference })
}

/** All owner routes require the owner token. */
export async function handleOwner(request: Request, env: Env, path: string): Promise<Response> {
  if (!(await isOwner(request, env))) return fail('Owner access only.', 401)

  const method = request.method
  if (method !== 'GET' && !sameOrigin(request)) return fail('Not allowed.', 403)

  const url = new URL(request.url)

  if (path === '/api/owner/status' && method === 'GET') {
    return json({
      ok: true,
      sheet: sheetConfigured(env),
      delhivery: delhiveryConfigured(env),
      whatsapp: Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID),
      sms: Boolean(env.MSG91_AUTH_KEY),
      siteUrl: Boolean(env.SITE_URL),
    })
  }

  if (!sheetConfigured(env)) return fail('The order Sheet is not connected yet.', 503)

  if (path === '/api/owner/orders' && method === 'GET') {
    const result = await sheetCall<{ orders: OrderSummaryRow[] }>(
      env,
      'listOrders',
      { limit: 40 },
    )
    return result.ok
      ? json({ ok: true, orders: result.data.orders })
      : fail(result.error, 502)
  }

  if (path === '/api/owner/order' && method === 'GET') {
    const reference = parseReference(url.searchParams.get('ref'))
    if (!reference) return fail('Enter a valid order reference.')

    const result = await loadOrder(env, reference)
    if (!result.ok) return fail(result.error, 502)
    if (!result.data.found || !result.data.order) {
      return fail('No order with that reference.', 404)
    }

    const log = await sheetCall<{ rows: NotificationLogRow[] }>(
      env,
      'listNotifications',
      { reference },
    )
    return json({
      ok: true,
      order: result.data.order,
      notifications: log.ok ? log.data.rows : [],
    })
  }

  if (method !== 'POST') return fail('Not found.', 404)

  const body = await readJson(request)
  if (!body) return fail('Invalid request.')

  const reference = parseReference(body.reference)
  if (!reference) return fail('Enter a valid order reference.')

  const save = async (fields: Record<string, unknown>, event: Sendable | null, send: boolean) => {
    const updated = await sheetCall<{ found: boolean; order?: SheetOrder }>(
      env,
      'updateOrder',
      { reference, fields },
    )

    if (!updated.ok) return fail(updated.error, 502)
    if (!updated.data.found || !updated.data.order) {
      return fail('No order with that reference.', 404)
    }

    const order = updated.data.order
    if (!event || !send || order.region !== 'international') {
      return json({ ok: true, order, notification: null })
    }

    const notification = await dispatch(env, event, order)
    if (
      event === 'international-quote' &&
      (notification.state === 'sent' || notification.state === 'partial')
    ) {
      await sheetCall(env, 'updateOrder', {
        reference,
        fields: { status: 'Quote sent' },
      })
    }

    return json({ ok: true, order, notification })
  }

  if (path === '/api/owner/delivery-charge') {
    const charge = parseCharge(body.deliveryCharge)
    if (charge === null) return fail('Enter the delivery charge in whole rupees.')

    const current = await loadOrder(env, reference)
    if (!current.ok) return fail(current.error, 502)
    if (!current.data.found || current.data.order?.region !== 'india') {
      return fail('No India order with that reference.', 404)
    }

    const canAwaitPayment = ['Order requested', 'Delivery charge pending', 'Awaiting payment']
      .includes(current.data.order.status)
    const status = canAwaitPayment ? { status: 'Awaiting payment' } : {}

    return save({ deliveryCharge: charge, ...status }, null, false)
  }

  if (path === '/api/owner/international-quote') {
    const charge = parseCharge(body.cargoCharge)
    const paymentLink = cleanText(body.paymentLink, 500)

    if (charge === null) return fail('Enter the cargo charge in whole rupees.')
    if (!isHttpsUrl(paymentLink)) return fail('Payment link must start with https://')

    return save(
      { cargoCharge: charge, paymentLink },
      'international-quote',
      body.send === true,
    )
  }

  if (path === '/api/owner/delivery-update') {
    const expectedArrival = cleanText(body.expectedArrival, 60)
    const trackingUrl = cleanText(body.trackingUrl, 300)

    if (expectedArrival.length < 3) return fail('Enter the expected arrival date.')
    if (trackingUrl && !isHttpsUrl(trackingUrl)) {
      return fail('Tracking link must start with https://')
    }

    return save(
      { expectedArrival, trackingUrl },
      'expected-arrival',
      body.send === true,
    )
  }

  if (path === '/api/owner/retry') {
    const event = EVENTS.find((candidate) => candidate === body.event)
    if (!event) return fail('Unknown message type.')

    const current = await loadOrder(env, reference)
    if (!current.ok) return fail(current.error, 502)
    if (!current.data.found || !current.data.order) {
      return fail('No order with that reference.', 404)
    }

    const order = current.data.order
    const message = buildMessage(event, order)
    if ('error' in message) return fail(message.error, 422)

    const notification = await dispatch(env, event, order)
    return json({ ok: true, order, notification })
  }

  return fail('Not found.', 404)
}