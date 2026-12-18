import type { Env } from './env'
import { sha256Hex } from './http'
import { sendSms, sendWhatsApp, type ChannelResult } from './notify'
import { sheetCall, type NotificationLogRow, type SheetOrder } from './sheets'
import {
  deliveryConfirmed,
  expectedArrival,
  internationalQuote,
  type MessageTemplate,
  type NotificationEvent,
  type NotifyOrder,
} from '../lib/notifications'
import { providerNumber } from '../lib/phone'
import { inr } from '../lib/pricing'

export type Sendable = Exclude<NotificationEvent, 'order-received'>

export function toNotifyOrder(o: SheetOrder): NotifyOrder {
  const shipping = o.region === 'india' ? o.deliveryCharge : o.cargoCharge
  return {
    reference: o.reference,
    region: o.region,
    name: o.name,
    items: o.items,
    subtotal: o.subtotal,
    shipping,
    total: shipping === null ? null : o.subtotal + shipping,
  }
}

/** Form-entered international numbers may lack the leading +. */
function recipient(o: SheetOrder): string | null {
  const raw = o.phone.trim()
  if (o.region === 'india') return providerNumber('india', raw)
  return providerNumber('international', raw.startsWith('+') ? raw : `+${raw.replace(/\D/g, '')}`)
}

function payInstructions(env: Env, o: NotifyOrder): string {
  const site = (env.SITE_URL ?? '').replace(/\/$/, '')
  if (!site) return 'Pay by UPI. Sunil will share the payment details.'
  const total = o.subtotal + (o.shipping ?? 0)
  return `Pay by UPI here: ${site}/pay/?ref=${encodeURIComponent(o.reference)}&amt=${total} (${inr(total)})`
}

/** The exact message for an event, built from what the Sheet currently holds. */
export function buildMessage(env: Env, event: Sendable, order: SheetOrder): { template: MessageTemplate; parts: string[] } | { error: string } {
  const n = toNotifyOrder(order)
  if (event === 'delivery-confirmed') {
    if (order.region !== 'india' || n.shipping === null) return { error: 'Confirm the delivery charge first.' }
    return { template: deliveryConfirmed(n, payInstructions(env, n)), parts: [String(n.shipping)] }
  }
  if (event === 'international-quote') {
    if (order.region !== 'international' || n.shipping === null || !order.paymentLink) {
      return { error: 'Enter the cargo charge and payment link first.' }
    }
    return { template: internationalQuote(n, n.shipping, order.paymentLink), parts: [String(n.shipping), order.paymentLink] }
  }
  if (!order.expectedArrival) return { error: 'Enter the expected arrival first.' }
  return {
    template: expectedArrival(n, order.expectedArrival, order.trackingUrl || undefined),
    parts: [order.expectedArrival, order.trackingUrl],
  }
}

export interface DispatchResult {
  state: 'sent' | 'partial' | 'failed' | 'already-sent' | 'in-progress' | 'log-unavailable'
  whatsapp: ChannelResult | null
  sms: ChannelResult | null
}

type Claim =
  | { state: 'new' }
  | { state: 'retry'; row: NotificationLogRow }
  | { state: 'done'; row: NotificationLogRow }
  | { state: 'in-progress'; row: NotificationLogRow }

const delivered = (s: string) => s === 'sent'

/**
 * Sends one customer notification at most once per distinct content.
 * The Sheet's Notification Log is claimed first (under a lock), so a double click, a retry
 * or two browser tabs cannot send the same message twice. A retry only re-sends failed channels.
 */
export async function dispatch(env: Env, event: Sendable, order: SheetOrder): Promise<DispatchResult> {
  const built = buildMessage(env, event, order)
  if ('error' in built) return { state: 'failed', whatsapp: { status: 'failed', detail: built.error }, sms: null }

  const key = `${order.reference}|${event}|${(await sha256Hex(built.parts.join('\u0001'))).slice(0, 16)}`
  const claim = await sheetCall<Claim>(env, 'claimNotification', { key, reference: order.reference, event })
  if (!claim.ok) return { state: 'log-unavailable', whatsapp: null, sms: { status: 'failed', detail: claim.error } }

  const c = claim.data
  if (c.state === 'in-progress') return { state: 'in-progress', whatsapp: null, sms: null }

  const previous = c.state === 'retry' || c.state === 'done' ? c.row : null
  const needWa = !previous || !delivered(previous.whatsapp.status)
  const needSms = !previous || !delivered(previous.sms.status)
  if (!needWa && !needSms) {
    return {
      state: 'already-sent',
      whatsapp: { status: 'sent', detail: previous?.whatsapp.detail ?? '' },
      sms: { status: 'sent', detail: previous?.sms.detail ?? '' },
    }
  }

  const to = recipient(order)
  const [whatsapp, sms] = await Promise.all([
    needWa ? sendWhatsApp(env, event, to, built.template) : Promise.resolve<ChannelResult>({ status: 'sent', detail: previous?.whatsapp.detail ?? '' }),
    needSms ? sendSms(env, event, to, built.template) : Promise.resolve<ChannelResult>({ status: 'sent', detail: previous?.sms.detail ?? '' }),
  ])

  await sheetCall(env, 'recordNotification', { key, whatsapp, sms })

  const anySent = delivered(whatsapp.status) || delivered(sms.status)
  const allSent = delivered(whatsapp.status) && delivered(sms.status)
  return { state: allSent ? 'sent' : anySent ? 'partial' : 'failed', whatsapp, sms }
}
