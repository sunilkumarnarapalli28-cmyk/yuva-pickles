import type { Env } from './env'
import { sha256Hex } from './http'
import { sendSms, sendWhatsApp, type ChannelResult } from './notify'
import { sheetCall, type NotificationLogRow, type SheetOrder } from './sheets'
import {
  expectedArrival,
  internationalQuote,
  type MessageTemplate,
  type NotificationEvent,
  type NotifyOrder,
} from '../lib/notifications'
import { providerNumber } from '../lib/phone'

export type Sendable = Exclude<NotificationEvent, 'order-received'>

export function toNotifyOrder(order: SheetOrder): NotifyOrder {
  const shipping = order.region === 'india' ? order.deliveryCharge : order.cargoCharge

  return {
    reference: order.reference,
    region: order.region,
    name: order.name,
    items: order.items,
    subtotal: order.subtotal,
    shipping,
    total: shipping === null ? null : order.subtotal + shipping,
  }
}

function recipient(order: SheetOrder): string | null {
  const phone = order.phone.trim()
  const withCountryCode = phone.startsWith('+') ? phone : `+${phone.replace(/\D/g, '')}`
  return providerNumber('international', withCountryCode)
}

export function buildMessage(
  event: Sendable,
  order: SheetOrder,
): { template: MessageTemplate; parts: string[] } | { error: string } {
  if (order.region !== 'international' || event === 'delivery-confirmed') {
    return { error: 'Customer notifications are available for international orders only.' }
  }

  const notificationOrder = toNotifyOrder(order)

  if (event === 'international-quote') {
    const cargoCharge = notificationOrder.shipping
    if (cargoCharge === null || !order.paymentLink) {
      return { error: 'Enter the cargo charge and payment link first.' }
    }

    return {
      template: internationalQuote(notificationOrder, cargoCharge, order.paymentLink),
      parts: [String(cargoCharge), order.paymentLink],
    }
  }

  if (!order.expectedArrival) {
    return { error: 'Enter the expected arrival first.' }
  }

  return {
    template: expectedArrival(
      notificationOrder,
      order.expectedArrival,
      order.trackingUrl || undefined,
    ),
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

const delivered = (status: string) => status === 'sent'

export async function dispatch(
  env: Env,
  event: Sendable,
  order: SheetOrder,
): Promise<DispatchResult> {
  const built = buildMessage(event, order)
  if ('error' in built) {
    return {
      state: 'failed',
      whatsapp: { status: 'failed', detail: built.error },
      sms: null,
    }
  }

  const contentHash = (await sha256Hex(built.parts.join('\u0001'))).slice(0, 16)
  const key = `${order.reference}|${event}|${contentHash}`
  const claim = await sheetCall<Claim>(env, 'claimNotification', {
    key,
    reference: order.reference,
    event,
  })

  if (!claim.ok) {
    return {
      state: 'log-unavailable',
      whatsapp: null,
      sms: { status: 'failed', detail: claim.error },
    }
  }

  const claimed = claim.data
  if (claimed.state === 'in-progress') {
    return { state: 'in-progress', whatsapp: null, sms: null }
  }

  const previous = claimed.state === 'retry' || claimed.state === 'done' ? claimed.row : null
  const needsWhatsApp = !previous || !delivered(previous.whatsapp.status)
  const needsSms = !previous || !delivered(previous.sms.status)

  if (!needsWhatsApp && !needsSms) {
    return {
      state: 'already-sent',
      whatsapp: { status: 'sent', detail: previous?.whatsapp.detail ?? '' },
      sms: { status: 'sent', detail: previous?.sms.detail ?? '' },
    }
  }

  const to = recipient(order)
  const [whatsapp, sms] = await Promise.all([
    needsWhatsApp
      ? sendWhatsApp(env, event, to, built.template)
      : Promise.resolve<ChannelResult>({
          status: 'sent',
          detail: previous?.whatsapp.detail ?? '',
        }),
    needsSms
      ? sendSms(env, event, to, built.template)
      : Promise.resolve<ChannelResult>({
          status: 'sent',
          detail: previous?.sms.detail ?? '',
        }),
  ])

  await sheetCall(env, 'recordNotification', { key, whatsapp, sms })

  const anySent = delivered(whatsapp.status) || delivered(sms.status)
  const allSent = delivered(whatsapp.status) && delivered(sms.status)

  return { state: allSent ? 'sent' : anySent ? 'partial' : 'failed', whatsapp, sms }
}