import {
  integrations,
  isGoogleFormReady,
  isInternationalFormReady,
  isPaymentFormReady,
} from '@/config/integrations'
import { whatsappUrl } from '@/config/site'
import { itemsSummary, type OrderRecord, type SubmitMode } from './orders'
import type { OrderItemInput } from './order-pricing'
import type { CustomerDetails } from './orders'

export interface SubmitResult {
  mode: SubmitMode
  message?: string
  /** The server's authoritative order (recalculated prices), when saved. */
  order?: OrderRecord
  duplicate?: boolean
  /** Server says the delivery charge changed since the customer last saw it. */
  quoteChanged?: { deliveryCharge: number | null }
}

interface OrderApiResponse {
  ok: boolean
  code?: string
  error?: string
  duplicate?: boolean
  order?: OrderRecord
  deliveryCharge?: number | null
}

/** Saves an India order. 'sent' is returned only after the Worker confirms the Sheet write. */
export async function submitIndiaOrder(args: {
  reference: string
  customer: CustomerDetails
  items: OrderItemInput[]
  expectedDelivery: number | null
}): Promise<SubmitResult> {
  const cfg = integrations.indiaOrders
  if (!cfg.enabled) {
    return { mode: 'draft', message: 'Order saving is switched off in this draft, so nothing was sent or saved.' }
  }
  try {
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    })
    const data = (await res.json().catch(() => null)) as OrderApiResponse | null
    if (res.status === 409 && data?.code === 'quote_changed') {
      return {
        mode: 'failed',
        quoteChanged: { deliveryCharge: data.deliveryCharge ?? null },
        message: 'The delivery charge was updated. Please review it and place your order again.',
      }
    }
    if (res.ok && data?.ok && data.order) {
      return { mode: 'sent', order: data.order, duplicate: Boolean(data.duplicate) }
    }
    return {
      mode: 'failed',
      message: data?.error ?? 'We could not save your order. Nothing was charged. Please try again or message us on WhatsApp.',
    }
  } catch {
    return {
      mode: 'failed',
      message: 'We could not reach the server, so your order was not saved. Please try again or message us on WhatsApp.',
    }
  }
}

const trim = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

/** International: link to the Google Form with only non-personal fields prefilled. */
export function internationalFormUrl(order: OrderRecord): string | null {
  if (!isInternationalFormReady()) return null
  const f = integrations.internationalForm
  const params = new URLSearchParams({ usp: 'pp_url' })
  params.set(f.entries.reference, order.reference)
  params.set(f.entries.cartSummary, trim(itemsSummary(order), 1200))
  params.set(f.entries.productSubtotal, String(order.subtotal))
  if (f.countryEntry && order.customer.country) params.set(f.countryEntry, order.customer.country)
  return `${f.viewFormUrl}?${params.toString()}`
}

/** Google Forms accepts cross-origin posts but returns an opaque response. */
async function postToGoogleForm(formResponseUrl: string, entries: Record<string, string>, values: Record<string, string> | CustomRequestValues) {
  const body = new URLSearchParams()
  for (const [field, entry] of Object.entries(entries)) body.set(entry, (values as Record<string, string>)[field] ?? '')
  await fetch(formResponseUrl, { method: 'POST', mode: 'no-cors', body })
}

export interface CustomRequestValues {
  name: string
  phone: string
  email: string
  location: string
  request: string
  orderReference: string
  orderDetails: string
  orderAmount: string
}

export async function submitCustomRequest(values: CustomRequestValues): Promise<SubmitResult> {
  const form = integrations.customRequestForm
  if (!isGoogleFormReady(form)) {
    return { mode: 'draft', message: 'The custom request form is not connected in this draft, so nothing was saved.' }
  }
  try {
    await postToGoogleForm(form.formResponseUrl, form.entries, values)
    return {
      mode: 'sent',
      message:
        'Your request was submitted to the form. Google does not let us confirm receipt from this page, so also tap Send in WhatsApp below to be sure Sunil sees it.',
    }
  } catch {
    return { mode: 'failed', message: 'We could not send your request. Please message us on WhatsApp instead.' }
  }
}

/** WhatsApp link to Sunil with the order and requirements already written. The customer must still tap Send. */
export function customRequestWhatsAppUrl(values: Pick<CustomRequestValues, 'name' | 'request' | 'orderReference' | 'orderDetails' | 'orderAmount'>): string {
  const lines = [
    `Hi YUVA, this is ${values.name || 'a customer'}. I have a custom requirement.`,
    values.orderReference ? `Order reference: ${values.orderReference}` : '',
    values.orderDetails ? `Items: ${values.orderDetails}` : '',
    values.orderAmount ? `Amount: ${values.orderAmount}` : '',
    values.request ? `Requirement: ${values.request}` : '',
  ].filter(Boolean)
  return whatsappUrl(lines.join('\n'))
}

/** Link to the "I've Paid" Google Form with the reference and amount prefilled. */
export function paymentReportedUrl(reference: string, expectedAmount: number): string | null {
  if (!isPaymentFormReady()) return null
  const f = integrations.paymentReportedForm
  const params = new URLSearchParams({ usp: 'pp_url' })
  params.set(f.entries.reference, reference)
  params.set(f.entries.expectedAmount, String(expectedAmount))
  return `${f.viewFormUrl}?${params.toString()}`
}
