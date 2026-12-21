import { sheetConfigured, type Env } from './env'
import { fetchWithTimeout } from './http'

/**
 * The order Sheet stays private. Only this Worker talks to it, through the Apps Script web app in
 * scripts/india-orders.gs, which is protected by a shared secret and runs as Sunil.
 */
export type SheetResult<T> = { ok: true; data: T } | { ok: false; error: string }

export interface SheetOrder {
  reference: string
  region: 'india' | 'international'
  tab: string
  createdAt: string
  name: string
  phone: string
  email: string
  country: string
  items: string
  subtotal: number
  deliveryCharge: number | null
  cargoCharge: number | null
  paymentLink: string
  total: number | null
  status: string
  paymentStatus?: string
  indiaWhatsAppConsent?: boolean
  capturedPaise?: number | null
  expectedArrival: string
  trackingUrl: string
}

export interface OrderSummaryRow {
  reference: string
  region: 'india' | 'international'
  name: string
  status: string
  subtotal: number
  shipping: number | null
  createdAt: string
}

export type ChannelState = { status: string; detail: string }
export interface NotificationLogRow {
  key: string
  reference: string
  event: string
  createdAt: string
  whatsapp: ChannelState
  sms: ChannelState
}

export async function sheetCall<T>(env: Env, action: string, payload: Record<string, unknown> = {}): Promise<SheetResult<T>> {
  if (!sheetConfigured(env)) return { ok: false, error: 'The order Sheet is not connected yet.' }
  try {
    const res = await fetchWithTimeout(
      env.SHEETS_WEBHOOK_URL as string,
      {
        method: 'POST',
        headers: { 'content-type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ secret: env.SHEETS_WEBHOOK_SECRET, action, ...payload }),
        redirect: 'follow',
      },
      25_000,
    )
    const text = await res.text()
    let parsed: { ok?: boolean; data?: T; error?: string } | null = null
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = null
    }
    if (!parsed) return { ok: false, error: 'The Sheet service returned an unexpected response.' }
    if (parsed.ok) return { ok: true, data: parsed.data as T }
    return { ok: false, error: parsed.error ?? 'The Sheet rejected the request.' }
  } catch {
    return { ok: false, error: 'Could not reach the Sheet service.' }
  }
}
