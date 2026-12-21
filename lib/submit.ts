import {
  integrations,
  isGoogleFormReady,
  isInternationalFormReady,
  isPaymentFormReady,
} from '@/config/integrations'
import { whatsappUrl } from '@/config/site'
import {
  itemsSummary,
  type CustomerDetails,
  type OrderRecord,
  type SubmitMode,
} from './orders'
import type { OrderItemInput } from './order-pricing'
import type { DeliveryService } from './shipping'

export interface SubmitResult {
  mode: SubmitMode
  message?: string
  order?: OrderRecord
  duplicate?: boolean
  referenceConflict?: boolean
  trackingSaved?: boolean
  quoteChanged?: { deliveryCharge: number | null }
}

interface OrderApiResponse {
  ok: boolean
  code?: string
  error?: string
  duplicate?: boolean
  trackingSaved?: boolean
  order?: OrderRecord
  charge?: number | null
  deliveryCharge?: number | null
}

export async function submitIndiaOrder(args: {
  reference: string
  trackingToken?: string
  customer: CustomerDetails
  items: OrderItemInput[]
  expectedDelivery: number | null
  whatsappConsent?: boolean
  deliveryService?: DeliveryService
}): Promise<SubmitResult> {
  const config = integrations.indiaOrders

  if (!config.enabled) {
    return {
      mode: 'draft',
      message: 'Order saving is switched off in this draft, so nothing was sent or saved.',
    }
  }

  try {
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    })

    const data = (await response.json().catch(() => null)) as OrderApiResponse | null

    if (response.status === 409 && data?.code === 'reference_conflict') {
      return { mode: 'failed', referenceConflict: true, message: data.error }
    }

    if (response.status === 409 && data?.code === 'quote_changed') {
      return {
        mode: 'failed',
        quoteChanged: {
          deliveryCharge: data.charge !== undefined ? data.charge : (data.deliveryCharge ?? null),
        },
        message: data.error ?? 'The delivery charge changed. Please review your total and try again.',
      }
    }

    if (response.ok && data?.ok && data.order) {
      return {
        mode: 'sent', order: data.order, duplicate: Boolean(data.duplicate), trackingSaved: data.trackingSaved === true,
      }
    }

    return {
      mode: 'failed',
      message: data?.error ?? 'We could not confirm your order. Please try again or message us on WhatsApp.',
    }
  } catch {
    return {
      mode: 'failed',
      message: 'We could not reach the server to confirm your order. Please try again or message us on WhatsApp.',
    }
  }
}

const trim = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text

/** Link to the international form with the order details prefilled. */
export function internationalFormUrl(order: OrderRecord): string | null {
  if (!isInternationalFormReady()) return null

  const form = integrations.internationalForm
  const params = new URLSearchParams({ usp: 'pp_url' })

  params.set(form.entries.reference, order.reference)
  params.set(form.entries.cartSummary, trim(itemsSummary(order), 1200))
  params.set(form.entries.productSubtotal, String(order.subtotal))

  if (form.countryEntry && order.customer.country) {
    params.set(form.countryEntry, order.customer.country)
  }

  return `${form.viewFormUrl}?${params.toString()}`
}

/** Google Forms accepts cross-origin posts but returns an opaque response. */
async function postToGoogleForm(
  formResponseUrl: string,
  entries: Record<string, string>,
  values: Record<string, string> | CustomRequestValues,
) {
  const body = new URLSearchParams()

  for (const [field, entry] of Object.entries(entries)) {
    body.set(entry, (values as Record<string, string>)[field] ?? '')
  }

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
    return {
      mode: 'draft',
      message: 'The custom request form is not connected in this draft, so nothing was saved.',
    }
  }

  try {
    await postToGoogleForm(form.formResponseUrl, form.entries, values)
    return {
      mode: 'sent',
      message:
        'Your request was submitted to the form. Google does not let us confirm receipt from this page, so also tap Send in WhatsApp below to be sure Sunil sees it.',
    }
  } catch {
    return {
      mode: 'failed',
      message: 'We could not send your request. Please message us on WhatsApp instead.',
    }
  }
}

/** Prefill the WhatsApp message for a custom request. */
export function customRequestWhatsAppUrl(
  values: Pick<
    CustomRequestValues,
    'name' | 'request' | 'orderReference' | 'orderDetails' | 'orderAmount'
  >,
): string {
  const lines = [
    `Hi YUVA, this is ${values.name || 'a customer'}. I have a custom requirement.`,
    values.orderReference ? `Order reference: ${values.orderReference}` : '',
    values.orderDetails ? `Items: ${values.orderDetails}` : '',
    values.orderAmount ? `Amount: ${values.orderAmount}` : '',
    values.request ? `Requirement: ${values.request}` : '',
  ].filter(Boolean)

  return whatsappUrl(lines.join('\n'))
}

/** Prefill the payment report with the order reference and expected amount. */
export function paymentReportedUrl(reference: string, expectedAmount: number): string | null {
  if (!isPaymentFormReady()) return null

  const form = integrations.paymentReportedForm
  const params = new URLSearchParams({ usp: 'pp_url' })

  params.set(form.entries.reference, reference)
  params.set(form.entries.expectedAmount, String(expectedAmount))

  return `${form.viewFormUrl}?${params.toString()}`
}
