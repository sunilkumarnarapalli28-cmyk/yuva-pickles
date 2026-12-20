import { INDIA_REFERENCE_PATTERN } from '../lib/orders'
import type { Env } from './env'
import { fail, json, readJson, sameOrigin } from './http'
import { razorpayOrderId, razorpayPaymentId, razorpayRequest, readRazorpayOrderAccess, verifyRazorpaySignature } from './razorpay'
import { sheetCall } from './sheets'

const receiptPrefix = 'YUVA-LIVE-'
const maxWebhookBytes = 65_536

interface LiveOrder {
  found: boolean
  enrolled?: boolean
  payable?: boolean
  amount?: number
  orderId?: string
}

interface ProviderOrder {
  id: string
  receipt: string
  amount: number
  currency: string
  status: string
  amount_paid: number
  amount_due: number
}

interface ProviderPayment {
  id: string
  order_id: string
  amount: number
  currency: string
  status: string
  captured: boolean
  amount_refunded: number
}

type PaymentOutcome = 'paid' | 'review' | 'unmatched'

export interface RazorpayLiveReceipt {
  reference: string
  orderId: string
  paymentId: string
  amount: number
  eventId?: string
}

function productionOrigin(request: Request, env: Env) {
  const site = env.SITE_URL
  if (!site || !URL.canParse(site)) return false
  const expected = new URL(site)
  return expected.protocol === 'https:' && new URL(request.url).origin === expected.origin
}

function liveCredentials(request: Request, env: Env) {
  const id = env.RAZORPAY_LIVE_KEY_ID?.trim()
  const secret = env.RAZORPAY_LIVE_KEY_SECRET?.trim()
  if (!productionOrigin(request, env) || !sameOrigin(request) || !id || !/^rzp_live_[a-zA-Z0-9]+$/.test(id) || !secret) return null
  return { id, secret }
}

function webhookSecret(env: Env) {
  const secret = env.RAZORPAY_LIVE_WEBHOOK_SECRET?.trim()
  return secret && secret.length >= 32 ? secret : null
}

export function enrollNewRazorpayLiveOrders(request: Request, env: Env) {
  return env.RAZORPAY_LIVE_CHECKOUT === 'all' && Boolean(liveCredentials(request, env) && webhookSecret(env) && env.RAZORPAY_PAYMENT_EVENTS)
}

export function razorpayLiveAvailability(request: Request, env: Env, reference: string, enrolled: boolean) {
  const mode = env.RAZORPAY_LIVE_CHECKOUT
  const selected = mode === reference || (mode === 'all' && enrolled)
  if (selected && liveCredentials(request, env) && webhookSecret(env) && env.RAZORPAY_PAYMENT_EVENTS) return 'available'
  return enrolled || selected ? 'paused' : undefined
}

function isFreshOrder(order: ProviderOrder, receipt: string, amount: number) {
  return order?.receipt === receipt && razorpayOrderId.test(order.id) && order.currency === 'INR' &&
    order.amount === amount && order.status === 'created' && order.amount_paid === 0 && order.amount_due === amount
}

async function providerOrderFor(credentials: { id: string; secret: string }, receipt: string, amount: number) {
  try {
    return await razorpayRequest<ProviderOrder>(credentials, '/orders', { receipt, amount, currency: 'INR', partial_payment: false })
  } catch (error) {
    // Recover an order that Razorpay accepted even if the response was lost.
    const query = new URLSearchParams({ receipt, count: '10' })
    const prior = await razorpayRequest<{ items: ProviderOrder[] }>(credentials, `/orders?${query}`)
    const recoverable = prior.items.find((order) => isFreshOrder(order, receipt, amount))
    if (!recoverable) throw error
    return recoverable
  }
}

export async function handleRazorpayLiveCheckout(request: Request, env: Env): Promise<Response> {
  const credentials = liveCredentials(request, env)
  if (!credentials || !webhookSecret(env)) return fail('Razorpay checkout is unavailable.', 503)
  const access = await readRazorpayOrderAccess(await readJson(request, 2048))
  if (!access) return fail('Order not found.', 404)
  const saved = await sheetCall<LiveOrder>(env, 'getRazorpayLiveOrder', access)
  if (!saved.ok) return fail('Could not load payment details. Please try again.', 502)
  if (!saved.data.found) return fail('Order not found.', 404)
  if (razorpayLiveAvailability(request, env, access.reference, saved.data.enrolled === true) !== 'available') {
    return fail('Razorpay checkout is unavailable for this order.', 409)
  }
  const { amount, payable } = saved.data
  if (!payable || typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 100) {
    return fail('This order is not ready for payment. Refresh the order status.', 409)
  }

  let orderId = saved.data.orderId
  if (!orderId) {
    const receipt = `${receiptPrefix}${access.reference}`
    let candidate: ProviderOrder
    try {
      candidate = await providerOrderFor(credentials, receipt, amount)
    } catch (error) {
      console.error('Razorpay live order creation failed', error)
      return fail('Razorpay could not open checkout. Please try again.', 502)
    }
    if (!isFreshOrder(candidate, receipt, amount)) return fail('Razorpay returned an unexpected order.', 502)

    // Only the ID committed under the Sheet lock can be sent to Checkout.
    const bound = await sheetCall<LiveOrder>(env, 'bindRazorpayLiveOrder', { ...access, orderId: candidate.id, amount })
    if (!bound.ok) return fail('Could not save payment details. Please try again.', 502)
    if (!bound.data.payable || bound.data.amount !== amount) return fail('Refresh the order before paying.', 409)
    orderId = bound.data.orderId
  }

  if (!orderId || !razorpayOrderId.test(orderId)) return fail('The Razorpay order is unavailable.', 502)
  return json({ ok: true, keyId: credentials.id, orderId, amount, currency: 'INR' })
}

function capturedPayment(payment: ProviderPayment, orderId: string, amount: number) {
  return payment?.currency === 'INR' && payment.order_id === orderId && payment.amount === amount &&
    payment.status === 'captured' && payment.captured === true && payment.amount_refunded === 0 && razorpayPaymentId.test(payment.id)
}

function capturedReceipt(reference: string, payment: ProviderPayment, eventId?: string): RazorpayLiveReceipt {
  return { reference, orderId: payment.order_id, paymentId: payment.id, amount: payment.amount, eventId }
}

export async function recordRazorpayLiveReceipt(env: Env, receipt: RazorpayLiveReceipt) {
  const result = await sheetCall<{ outcome: PaymentOutcome }>(env, 'recordRazorpayLivePayment', { ...receipt })
  if (!result.ok || result.data.outcome === 'unmatched') {
    console.error('Razorpay captured payment needs reconciliation', receipt)
    return null
  }
  return result.data.outcome
}

export async function handleRazorpayLiveConfirmation(request: Request, env: Env): Promise<Response> {
  const credentials = liveCredentials(request, env)
  if (!credentials) return fail('Razorpay confirmation is unavailable.', 503)
  const body = await readJson(request, 2048)
  const access = await readRazorpayOrderAccess(body)
  if (!body || !access) return fail('Order not found.', 404)
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body
  if (typeof orderId !== 'string' || !razorpayOrderId.test(orderId) || typeof paymentId !== 'string' ||
      !razorpayPaymentId.test(paymentId) || typeof signature !== 'string') return fail('Invalid payment response.')

  const saved = await sheetCall<LiveOrder>(env, 'getRazorpayLiveOrder', access)
  if (!saved.ok) return fail('Payment verification is delayed. Use your private order link to check again.', 502)
  if (!saved.data.found || saved.data.orderId !== orderId || typeof saved.data.amount !== 'number') {
    return fail('Payment does not match this order.', 409)
  }
  if (!await verifyRazorpaySignature(signature, `${saved.data.orderId}|${paymentId}`, credentials.secret)) return fail('Invalid payment signature.', 403)

  let payment: ProviderPayment
  try {
    payment = await razorpayRequest(credentials, `/payments/${paymentId}`)
  } catch (error) {
    console.error('Razorpay payment lookup failed', error)
    return fail('Payment verification is delayed. Use your private order link to check again.', 502)
  }
  if (payment.id !== paymentId || payment.order_id !== orderId || payment.amount !== saved.data.amount || payment.currency !== 'INR') {
    return fail('The payment details do not match this order.', 409)
  }
  if (!capturedPayment(payment, orderId, saved.data.amount)) return json({ ok: false, pending: true }, 202)

  const result = await recordRazorpayLiveReceipt(env, capturedReceipt(access.reference, payment))
  return result ? json({ ok: true, paid: result === 'paid', review: result === 'review' })
    : fail('Payment verification is delayed. Use your private order link to check again.', 502)
}

async function readWebhookBytes(request: Request): Promise<ArrayBuffer | null> {
  if (Number(request.headers.get('content-length')) > maxWebhookBytes || !request.body) return null
  const reader = request.body.getReader()
  const bytes = new Uint8Array(maxWebhookBytes)
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return bytes.buffer.slice(0, length)
      if (length + value.length > maxWebhookBytes) {
        await reader.cancel()
        return null
      }
      bytes.set(value, length)
      length += value.length
    }
  } finally {
    reader.releaseLock()
  }
}

export async function handleRazorpayLiveWebhook(request: Request, env: Env): Promise<Response> {
  const secret = webhookSecret(env)
  const queue = env.RAZORPAY_PAYMENT_EVENTS
  if (!secret || !queue || !productionOrigin(request, env)) return fail('Webhook is unavailable.', 503)
  const signature = request.headers.get('x-razorpay-signature') ?? ''
  const eventId = request.headers.get('x-razorpay-event-id') ?? ''
  if (!/^[a-f0-9]{64}$/i.test(signature) || !/^[a-zA-Z0-9_-]{1,120}$/.test(eventId)) return fail('Invalid webhook credentials.', 401)
  const raw = await readWebhookBytes(request)
  if (!raw) return fail('Invalid webhook body size.', 413)
  if (!await verifyRazorpaySignature(signature, raw, secret)) return fail('Invalid webhook signature.', 401)

  let event: { event?: string; payload?: { order?: { entity?: ProviderOrder }; payment?: { entity?: ProviderPayment } } }
  try {
    event = JSON.parse(new TextDecoder().decode(raw))
  } catch {
    return fail('Invalid webhook message.')
  }
  if (!event || event.event !== 'order.paid') return json({ ok: true, ignored: true })
  const order = event.payload?.order?.entity
  const payment = event.payload?.payment?.entity
  if (typeof order?.receipt !== 'string' || !order.receipt.startsWith(receiptPrefix)) return json({ ok: true, ignored: true })
  const reference = order.receipt.slice(receiptPrefix.length)
  if (!INDIA_REFERENCE_PATTERN.test(reference) || !razorpayOrderId.test(order.id) || order.status !== 'paid' ||
      !Number.isSafeInteger(order.amount) || order.amount < 100 || order.currency !== 'INR' ||
      order.amount_due !== 0 || order.amount_paid !== order.amount || !payment || !capturedPayment(payment, order.id, order.amount)) {
    console.error('Unexpected Razorpay order.paid payload for YUVA', { eventId, reference })
    return fail('Webhook payment did not match the captured order.', 422)
  }

  // Acknowledge after the durable queue accepts the receipt. Apps Script writes run separately.
  try {
    await queue.send(capturedReceipt(reference, payment, eventId))
    return json({ ok: true, queued: true })
  } catch (error) {
    console.error('Could not enqueue the Razorpay payment', { eventId, reference, error })
    return fail('Could not queue the payment yet.', 503)
  }
}
