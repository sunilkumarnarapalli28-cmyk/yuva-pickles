import type { Env } from './env'
import { fail, json, readJson, sameOrigin } from './http'
import {
  razorpayOrderId as orderIdPattern, razorpayPaymentId as paymentIdPattern, razorpayRequest as razorpay,
  readRazorpayOrderAccess as readOrderAccess, verifyRazorpaySignature as validSignature,
} from './razorpay'
import { sheetCall } from './sheets'

interface TestOrder {
  found: boolean
  payable?: boolean
  paid?: boolean
  amount?: number
  orderId?: string
}

export function getRazorpayTestCredentials(request: Request, env: Env) {
  const hostname = new URL(request.url).hostname
  const id = env.RAZORPAY_TEST_KEY_ID?.trim()
  const secret = env.RAZORPAY_TEST_KEY_SECRET?.trim()
  if (hostname !== '127.0.0.1' && hostname !== 'localhost') return null
  if (!id || !/^rzp_test_[a-zA-Z0-9]+$/.test(id) || !secret || !sameOrigin(request)) return null
  return { id, secret }
}


export async function handleRazorpayTestCheckout(request: Request, env: Env): Promise<Response> {
  const credentials = getRazorpayTestCredentials(request, env)
  if (!credentials) return fail('Test checkout is unavailable.', 404)
  const access = await readOrderAccess(await readJson(request, 2048))
  if (!access) return fail('Order not found.', 404)

  const saved = await sheetCall<TestOrder>(env, 'getRazorpayTestOrder', access)
  if (!saved.ok) return fail('Check the test Sheet configuration.', 502)
  if (!saved.data.found) return fail('Order not found.', 404)
  const { amount, payable } = saved.data
  if (!payable || typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 100) {
    return fail('This order is not ready for payment.', 409)
  }

  let orderId = saved.data.orderId
  if (!orderId) {
    let created: { id: string; amount: number; currency: string; receipt: string }
    try {
      created = await razorpay(credentials, '/orders', { amount, currency: 'INR', receipt: access.reference, partial_payment: false })
    } catch (error) {
      console.error('Razorpay test order failed', error)
      return fail('Razorpay could not create a test order. Check your Test Mode keys.', 502)
    }
    if (!orderIdPattern.test(created.id) || created.amount !== amount || created.currency !== 'INR' || created.receipt !== access.reference) {
      return fail('Razorpay returned an unexpected order.', 502)
    }
    // Expose only the order bound by the Sheet. Concurrent requests reuse the same binding.
    const bound = await sheetCall<TestOrder>(env, 'bindRazorpayTestOrder', { ...access, candidate: created.id, amount })
    if (!bound.ok) return fail('Could not save the test payment order. Try again.', 502)
    if (!bound.data.payable || bound.data.amount !== amount) return fail('Refresh the order before paying.', 409)
    orderId = bound.data.orderId
  }

  if (!orderId || !orderIdPattern.test(orderId)) return fail('The test payment order is unavailable.', 502)
  return json({ ok: true, keyId: credentials.id, orderId, amount, currency: 'INR' })
}

export async function handleRazorpayTestConfirmation(request: Request, env: Env): Promise<Response> {
  const credentials = getRazorpayTestCredentials(request, env)
  if (!credentials) return fail('Test checkout is unavailable.', 404)
  const body = await readJson(request, 2048)
  const access = await readOrderAccess(body)
  if (!body || !access) return fail('Order not found.', 404)
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body
  if (typeof orderId !== 'string' || !orderIdPattern.test(orderId) || typeof paymentId !== 'string' ||
      !paymentIdPattern.test(paymentId) || typeof signature !== 'string') return fail('Invalid payment response.')

  const saved = await sheetCall<TestOrder>(env, 'getRazorpayTestOrder', access)
  if (!saved.ok) return fail('Could not check the order. Try checking payment again.', 502)
  if (!saved.data.found || saved.data.orderId !== orderId) return fail('Payment does not match this order.', 409)
  if (!await validSignature(signature, `${saved.data.orderId}|${paymentId}`, credentials.secret)) return fail('Invalid payment signature.', 403)

  let payment: { id: string; order_id: string; captured: boolean; status: string; amount: number; currency: string }
  try {
    payment = await razorpay(credentials, `/payments/${paymentId}`)
  } catch (error) {
    console.error('Razorpay test payment lookup failed', error)
    return fail('Could not verify the payment. Try checking it again.', 502)
  }
  if (payment.id !== paymentId || payment.order_id !== orderId || payment.amount !== saved.data.amount || payment.currency !== 'INR') {
    return fail('The payment details do not match this order.', 409)
  }
  if (payment.status !== 'captured' || payment.captured !== true) return json({ ok: false, pending: true }, 202)

  const recorded = await sheetCall<{ paid: boolean }>(env, 'recordRazorpayTestPayment', { ...access, orderId, paymentId, amount: payment.amount })
  if (!recorded.ok || !recorded.data.paid) return fail('Could not update the test Sheet. Try checking the payment again.', 502)
  return json({ ok: true, paid: true })
}
