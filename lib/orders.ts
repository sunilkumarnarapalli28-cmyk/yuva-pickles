import type { ResolvedLine, Totals } from './pricing'
import type { DeliveryService } from './shipping'

export type Region = 'india' | 'international'

export interface CustomerDetails {
  name: string
  phone: string
  email: string
  address: string
  city: string
  state: string
  postal: string
  country: string
}

export const emptyDetails: CustomerDetails = {
  name: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  state: '',
  postal: '',
  country: '',
}

export interface OrderLineRecord {
  name: string
  size: string
  qty: number
  unitOriginal: number
  unitFinal: number
  lineTotal: number
  note: string
}

export interface OrderRecord {
  reference: string
  region: Region
  createdAt: string
  customer: CustomerDetails
  lines: OrderLineRecord[]
  originalSubtotal: number
  subtotal: number
  discountTotal: number
  deliveryService?: DeliveryService
  /** Null until the delivery charge is confirmed. */
  deliveryCharge: number | null
  /** Null until the delivery charge is confirmed. */
  total: number | null
  status: string
}

/** A sent order has been saved to the Sheet. A handoff continues in Google Forms. */
export type SubmitMode = 'draft' | 'sent' | 'failed' | 'handoff'

export interface StoredOrder {
  order: OrderRecord
  submit: { mode: SubmitMode; message?: string }
  /** Prefilled international Google Form link. */
  handoffUrl?: string
  /** Contains the private token in the URL fragment. */
  trackingUrl?: string
  /** Whether this order came from Buy Now. */
  buyNow?: boolean
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function newReference(region: Region): string {
  const now = new Date()
  const year = String(now.getFullYear()).slice(2)
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const bytes = new Uint8Array(4)

  crypto.getRandomValues(bytes)

  const suffix = Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join('')
  return `YUVA-${region === 'india' ? 'IN' : 'INTL'}-${year}${month}${day}-${suffix}`
}

export const REFERENCE_PATTERN = /^YUVA-(IN|INTL)-\d{6}-[A-Z0-9]{4,8}$/
export const INDIA_REFERENCE_PATTERN = /^YUVA-IN-\d{6}-[A-Z0-9]{4,8}$/
export const ORDER_TRACKING_TOKEN_PATTERN = /^[a-f0-9]{64}$/

export interface IndiaOrderStatus {
  reference: string
  items: string
  subtotal: number
  deliveryCharge: number | null
  total: number | null
  expectedArrival: string
  status: string
  paymentStatus: 'Paid' | 'Cancelled' | 'Payment reported' | 'Payment needs review' | 'Awaiting total' | 'Awaiting payment'
  razorpayLive?: boolean
}

export function privateOrderPath(reference: string, trackingToken: string): string {
  return `/order/status/#${new URLSearchParams({ ref: reference, token: trackingToken })}`
}

export function buildOrder(args: {
  region: Region
  customer: CustomerDetails
  lines: ResolvedLine[]
  totals: Totals
  deliveryCharge: number | null
  deliveryService?: DeliveryService
  /** Use the same reference when retrying an order. */
  reference?: string
}): OrderRecord {
  const { region, customer, lines, totals, deliveryCharge, deliveryService } = args
  const activeLines = lines.filter((line) => !line.unavailable)
  const charge = region === 'india' ? deliveryCharge : null

  return {
    reference: args.reference ?? newReference(region),
    region,
    createdAt: new Date().toISOString(),
    customer: { ...customer, country: region === 'india' ? 'India' : customer.country },
    lines: activeLines.map((line) => ({
      name: line.product.name,
      size: line.size.label,
      qty: line.qty,
      unitOriginal: line.unitOriginal,
      unitFinal: line.unitFinal,
      lineTotal: line.lineFinal,
      note: line.note.trim(),
    })),
    originalSubtotal: totals.originalSubtotal,
    subtotal: totals.subtotal,
    discountTotal: totals.savings,
    deliveryService: region === 'india' ? deliveryService : undefined,
    deliveryCharge: charge,
    total: charge === null ? null : totals.subtotal + charge,
    status:
      region === 'india'
        ? charge === null
          ? 'Delivery charge pending'
          : 'Awaiting payment'
        : 'Awaiting order form',
  }
}

export function itemsSummary(order: OrderRecord): string {
  return order.lines
    .map((line) =>
      `${line.qty} x ${line.name} (${line.size})${line.note ? ` [Note: ${line.note}]` : ''}`,
    )
    .join('; ')
}
