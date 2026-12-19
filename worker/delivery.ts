import { delhiveryConfigured, type Env } from './env'
import { fetchWithTimeout } from './http'
import {
  chargeableGrams,
  manualDeliveryCharge,
  type DeliveryService,
} from '../lib/shipping'
import type { Totals } from '../lib/pricing'

export type DeliveryQuote = {
  charge: number | null
  source: 'delhivery' | 'manual' | 'none'
}

/** Get a prepaid parcel quote for the selected Delhivery service. */
async function delhiveryCharge(
  env: Env,
  pin: string,
  grams: number,
  service: DeliveryService,
): Promise<number | null> {
  const base = (env.DELHIVERY_BASE_URL || 'https://track.delhivery.com').replace(/\/$/, '')
  const params = new URLSearchParams({
    md: service === 'express' ? 'E' : 'S',
    ss: 'Delivered',
    d_pin: pin,
    o_pin: env.DELHIVERY_ORIGIN_PIN as string,
    cgm: String(Math.max(1, Math.round(grams))),
    pt: 'Pre-paid',
    cod: '0',
  })

  const response = await fetchWithTimeout(
    `${base}/api/kinko/v1/invoice/charges/.json?${params}`,
    {
      headers: {
        authorization: `Token ${env.DELHIVERY_TOKEN}`,
        accept: 'application/json',
      },
    },
    7_000,
  )

  if (!response.ok) return null

  const data: unknown = await response.json()
  const quote = Array.isArray(data) ? data[0] : data
  const amount =
    quote && typeof quote === 'object'
      ? (quote as Record<string, unknown>).total_amount
      : undefined

  const value =
    typeof amount === 'number' ? amount : typeof amount === 'string' ? Number(amount) : NaN

  if (!Number.isFinite(value) || value <= 0 || value > 20_000) return null

  return Math.ceil(value)
}

export async function resolveDelivery(
  env: Env,
  pin: string,
  totals: Totals,
  service: DeliveryService = env.DELHIVERY_MODE === 'E' ? 'express' : 'surface',
): Promise<DeliveryQuote> {
  if (delhiveryConfigured(env)) {
    try {
      const charge = await delhiveryCharge(env, pin, chargeableGrams(totals), service)
      if (charge !== null) return { charge, source: 'delhivery' }
    } catch {
      // Continue to the configured Surface fallback if the carrier request fails.
    }
  }

  const manual = service === 'surface' ? manualDeliveryCharge(totals) : null
  if (manual !== null) return { charge: manual, source: 'manual' }

  return { charge: null, source: 'none' }
}