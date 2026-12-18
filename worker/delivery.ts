import { delhiveryConfigured, type Env } from './env'
import { fetchWithTimeout } from './http'
import { chargeableGrams, manualDeliveryCharge } from '../lib/shipping'
import type { Totals } from '../lib/pricing'

export type DeliveryQuote = {
  charge: number | null
  source: 'delhivery' | 'manual' | 'none'
}

/**
 * Delhivery freight estimate for a prepaid parcel to an Indian PIN code.
 * Endpoint: GET /api/kinko/v1/invoice/charges/.json (Delhivery "Calculate shipping cost").
 * NOT VERIFIED against Sunil's account yet. Confirm the response with a real token before going live.
 */
async function delhiveryCharge(env: Env, pin: string, grams: number): Promise<number | null> {
  const base = (env.DELHIVERY_BASE_URL || 'https://track.delhivery.com').replace(/\/$/, '')
  const params = new URLSearchParams({
    md: env.DELHIVERY_MODE === 'E' ? 'E' : 'S',
    ss: 'Delivered',
    d_pin: pin,
    o_pin: env.DELHIVERY_ORIGIN_PIN as string,
    cgm: String(Math.max(1, Math.round(grams))),
    pt: 'Pre-paid',
    cod: '0',
  })
  const res = await fetchWithTimeout(
    `${base}/api/kinko/v1/invoice/charges/.json?${params}`,
    { headers: { authorization: `Token ${env.DELHIVERY_TOKEN}`, accept: 'application/json' } },
    7_000,
  )
  if (!res.ok) return null
  const data: unknown = await res.json()
  const first = Array.isArray(data) ? data[0] : data
  const amount = first && typeof first === 'object' ? (first as Record<string, unknown>).total_amount : undefined
  const value = typeof amount === 'number' ? amount : typeof amount === 'string' ? Number(amount) : NaN
  if (!Number.isFinite(value) || value <= 0 || value > 20_000) return null
  return Math.ceil(value)
}

/**
 * The delivery charge the Worker will accept for an order. Live carrier quote first,
 * Sunil's manual slabs second, otherwise null (Sunil confirms by hand).
 */
export async function resolveDelivery(env: Env, pin: string, totals: Totals): Promise<DeliveryQuote> {
  if (delhiveryConfigured(env)) {
    try {
      const live = await delhiveryCharge(env, pin, chargeableGrams(totals))
      if (live !== null) return { charge: live, source: 'delhivery' }
    } catch {
      // fall through to manual slabs
    }
  }
  const manual = manualDeliveryCharge(totals)
  if (manual !== null) return { charge: manual, source: 'manual' }
  return { charge: null, source: 'none' }
}
