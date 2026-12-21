import { siteConfig } from '../config/site'
import { inr } from './pricing'
import { itemsSummary, type OrderRecord } from './orders'

/**
 * Customer WhatsApp and SMS templates. Shared by the owner screen (draft previews)
 * and the Worker (what is actually sent), so the preview is exactly the message.
 *
 * WhatsApp business-initiated messages must use templates approved in Meta
 * Business Manager. `waParams` is the ordered list for {{1}}, {{2}}, ... in
 * the approved template body; `whatsapp` is the same text rendered for preview.
 * SMS in India must also use a DLT-registered template (see docs/SETUP.md).
 */
export type NotificationEvent = 'order-received' | 'delivery-confirmed' | 'international-quote' | 'expected-arrival' | 'india-arrival'

export interface MessageTemplate {
  event: NotificationEvent
  title: string
  trigger: string
  /** Rendered preview of the WhatsApp message. */
  whatsapp: string
  /** Rendered SMS text. */
  sms: string
  /** Ordered values for WhatsApp template variables {{1}}.. */
  waParams: string[]
  /** Ordered values for SMS template variables (MSG91 VAR1..). */
  smsVars: string[]
}

/** The few order facts a message needs. Built from an OrderRecord or read back from the Sheet. */
export interface NotifyOrder {
  reference: string
  region: 'india' | 'international'
  name: string
  items: string
  subtotal: number
  shipping: number | null
  total: number | null
}

export const toNotifyOrder = (o: OrderRecord): NotifyOrder => ({
  reference: o.reference,
  region: o.region,
  name: o.customer.name,
  items: itemsSummary(o),
  subtotal: o.subtotal,
  shipping: o.deliveryCharge,
  total: o.total,
})

const sign = `- Sunil, ${siteConfig.shortName}`
const firstName = (n: string) => n.trim().split(/\s+/)[0] || 'there'

export const WHATSAPP_TEMPLATE_BODIES = {
  'delivery-confirmed':
    'Hi {{1}}, your YUVA order {{2}} is confirmed.\nItems: {{3}}\nItem subtotal: {{4}}\nDelivery: {{5}}\nTotal to pay: {{6}}\n{{7}}',
  'international-quote':
    'Hi {{1}}, here is your final quote for YUVA order {{2}}.\nItem subtotal: {{3}}\nCargo delivery: {{4}}\nTotal: {{5}}\nPay securely here: {{6}}',
  'expected-arrival':
    'Hi {{1}}, your YUVA order {{2}} is on its way.\nItems: {{3}}\nOrder total: {{4}}\nExpected arrival: {{5}}\nTracking: {{6}}',
  'india-arrival':
    'Hi {{1}}, payment for your YUVA Homemade Pickles order {{2}} is confirmed.\n\nItems: {{3}}\nItem subtotal: {{4}}\nDelivery charge: {{5}}\nTotal paid: {{6}}\nExpected arrival: {{7}}\n\nThank you for ordering from YUVA Homemade Pickles.',
} as const

function fill(template: string, params: string[]): string {
  return template.replace(/\{\{(\d+)\}\}/g, (_, i) => params[Number(i) - 1] ?? '')
}

function totalText(o: NotifyOrder): string {
  return o.total !== null ? inr(o.total) : `${inr(o.subtotal)} + delivery to be confirmed`
}

export function orderReceived(o: NotifyOrder): MessageTemplate {
  const intl = o.region === 'international'
  const body = [
    `Hi ${firstName(o.name)}, thank you for your YUVA order request ${o.reference}.`,
    '',
    `Items: ${o.items}`,
    `Item subtotal: ${inr(o.subtotal)}`,
    intl
      ? "We'll confirm the cargo delivery charge and send your full total and payment link here on WhatsApp."
      : o.shipping === null
        ? "We'll confirm your delivery charge and final total here shortly. You can pay once it is confirmed."
        : `Delivery: ${inr(o.shipping)}. Total to pay: ${inr(o.total ?? o.subtotal)}.`,
    '',
    sign,
  ].join('\n')
  return {
    event: 'order-received',
    title: 'Order received',
    trigger: 'Preview only. The website and the form show the confirmation on screen.',
    whatsapp: body,
    sms: `YUVA: Thanks ${firstName(o.name)}! Order ${o.reference} received. We will confirm delivery and total on WhatsApp.`,
    waParams: [],
    smsVars: [],
  }
}

export function deliveryConfirmed(o: NotifyOrder, payInstructions: string): MessageTemplate {
  const shipping = o.shipping ?? 0
  const total = o.subtotal + shipping
  const waParams = [firstName(o.name), o.reference, o.items, inr(o.subtotal), inr(shipping), inr(total), payInstructions]
  return {
    event: 'delivery-confirmed',
    title: 'Delivery charge confirmed (India)',
    trigger: 'Sent by Sunil from the owner screen after he confirms the delivery charge.',
    whatsapp: fill(WHATSAPP_TEMPLATE_BODIES['delivery-confirmed'], waParams),
    sms: `YUVA: Order ${o.reference} total is ${inr(total)} (items ${inr(o.subtotal)} + delivery ${inr(shipping)}). Pay by UPI; details on WhatsApp.`,
    waParams,
    smsVars: [o.reference, inr(total)],
  }
}

export function internationalQuote(o: NotifyOrder, cargo: number, paymentLink: string): MessageTemplate {
  const total = o.subtotal + cargo
  const waParams = [firstName(o.name), o.reference, inr(o.subtotal), inr(cargo), inr(total), paymentLink]
  return {
    event: 'international-quote',
    title: 'International quote and payment link',
    trigger: 'Sent by Sunil from the owner screen after he enters the cargo charge and payment link in the sheet.',
    whatsapp: fill(WHATSAPP_TEMPLATE_BODIES['international-quote'], waParams),
    sms: `YUVA: Quote for ${o.reference}: items ${inr(o.subtotal)} + shipping ${inr(cargo)} = ${inr(total)}. Payment link sent on WhatsApp.`,
    waParams,
    smsVars: [o.reference, inr(total)],
  }
}

export function expectedArrival(o: NotifyOrder, arrival: string, tracking?: string): MessageTemplate {
  const waParams = [firstName(o.name), o.reference, o.items, totalText(o), arrival, tracking || 'Not available yet']
  return {
    event: 'expected-arrival',
    title: 'Expected arrival date',
    trigger: 'Sent only when Sunil submits an update on the owner screen. Customers cannot set this.',
    whatsapp: fill(WHATSAPP_TEMPLATE_BODIES['expected-arrival'], waParams),
    sms: `YUVA: Order ${o.reference} (${totalText(o)}) expected arrival: ${arrival}.${tracking ? ` Track: ${tracking}` : ''}`,
    waParams,
    smsVars: [o.reference, arrival, tracking || '-'],
  }
}

export function indiaArrival(
  order: { name: string; reference: string; items: string; subtotal: number; expectedArrival: string },
  deliveryCharge: number,
  total: number,
): MessageTemplate {
  const { name, reference, items, subtotal, expectedArrival } = order
  const waParams = [firstName(name), reference, items, inr(subtotal), inr(deliveryCharge), inr(total), expectedArrival]
  const smsVars = [reference, String(subtotal), String(deliveryCharge), String(total), expectedArrival]

  return {
    event: 'india-arrival',
    title: 'India delivery estimate',
    trigger: 'Sent after Sunil enters the expected arrival date in India Orders.',
    whatsapp: fill(WHATSAPP_TEMPLATE_BODIES['india-arrival'], waParams),
    sms: `YUVA order ${reference}: Items Rs ${subtotal}, delivery Rs ${deliveryCharge}, total Rs ${total}. Expected arrival: ${expectedArrival}.`,
    waParams,
    smsVars,
  }
}

export const sampleOrder: OrderRecord = {
  reference: 'YUVA-IN-261218-SAMPLE',
  region: 'india',
  createdAt: '2026-12-18T10:00:00.000Z',
  customer: {
    name: 'Sample Customer',
    phone: '9876543210',
    email: 'sample@example.com',
    address: '12 Sample Street',
    city: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    postal: '530026',
    country: 'India',
  },
  lines: [
    { name: 'Chicken Pickle', size: '500 g', qty: 1, unitOriginal: 600, unitFinal: 540, lineTotal: 540, note: 'Less oil please' },
    { name: 'Mango Avakaya', size: '250 g', qty: 2, unitOriginal: 150, unitFinal: 150, lineTotal: 300, note: '' },
  ],
  originalSubtotal: 900,
  subtotal: 840,
  discountTotal: 60,
  deliveryCharge: null,
  total: null,
  status: 'Delivery charge pending',
}
