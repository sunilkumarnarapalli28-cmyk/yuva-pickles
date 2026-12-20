import { INDIA_REFERENCE_PATTERN, ORDER_TRACKING_TOKEN_PATTERN } from '../lib/orders'
import { fetchWithTimeout, sha256Hex } from './http'

export const razorpayOrderId = /^order_[a-zA-Z0-9]{1,64}$/
export const razorpayPaymentId = /^pay_[a-zA-Z0-9]{1,64}$/

export async function readRazorpayOrderAccess(body: Record<string, unknown> | null) {
  if (!body || typeof body.reference !== 'string' || !INDIA_REFERENCE_PATTERN.test(body.reference) ||
      typeof body.trackingToken !== 'string' || !ORDER_TRACKING_TOKEN_PATTERN.test(body.trackingToken)) return null

  return { reference: body.reference, trackingTokenHash: await sha256Hex(body.trackingToken) }
}

export async function razorpayRequest<T>(credentials: { id: string; secret: string }, path: string, payload?: object): Promise<T> {
  const response = await fetchWithTimeout(`https://api.razorpay.com/v1${path}`, {
    method: payload ? 'POST' : 'GET',
    redirect: 'manual',
    headers: {
      authorization: `Basic ${btoa(`${credentials.id}:${credentials.secret}`)}`,
      ...(payload ? { 'content-type': 'application/json' } : {}),
    },
    body: payload ? JSON.stringify(payload) : undefined,
  })
  if (!response.ok) throw new Error(`Razorpay API returned ${response.status}`)
  return response.json() as Promise<T>
}

export async function verifyRazorpaySignature(signature: string, message: string | ArrayBuffer, secret: string) {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], (part) => Number.parseInt(part, 16))
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  return crypto.subtle.verify('HMAC', key, bytes, typeof message === 'string' ? encoder.encode(message) : message)
}
