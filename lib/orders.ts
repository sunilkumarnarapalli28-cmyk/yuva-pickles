import type { ResolvedLine, Totals } from './pricing'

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
  /** null = not yet confirmed by Sunil. */
  deliveryCharge: number | null
  /** null until the delivery charge is confirmed. */
  total: number | null
  status: string
}

/** 'sent' = the server confirmed the Sheet write. 'handoff' = continue in the international Google Form. */
export type SubmitMode = 'draft' | 'sent' | 'failed' | 'handoff'

export interface StoredOrder {
  order: OrderRecord
  submit: { mode: SubmitMode; message?: string }
  /** International: prefilled Google Form link (no personal details in it). */
  handoffUrl?: string
  /** True when the order came from Buy Now, so the cart is left untouched. */
  buyNow?: boolean
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function newReference(region: Region): string {
  const now = new Date()
  const d = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  const bytes = new Uint8Array(4)
  crypto.getRandomValues(bytes)
  const suffix = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
  return `YUVA-${region === 'india' ? 'IN' : 'INTL'}-${d}-${suffix}`
}

export const REFERENCE_PATTERN = /^YUVA-(IN|INTL)-\d{6}-[A-Z0-9]{4,8}$/

export function buildOrder(args: {
  region: Region
  customer: CustomerDetails
  lines: ResolvedLine[]
  totals: Totals
  deliveryCharge: number | null
  /** Reuse the same reference on a retry so the server can prevent duplicate rows. */
  reference?: string
}): OrderRecord {
  const { region, customer, lines, totals, deliveryCharge } = args
  const active = lines.filter((l) => !l.unavailable)
  const charge = region === 'india' ? deliveryCharge : null
  return {
    reference: args.reference ?? newReference(region),
    region,
    createdAt: new Date().toISOString(),
    customer: { ...customer, country: region === 'india' ? 'India' : customer.country },
    lines: active.map((l) => ({
      name: l.product.name,
      size: l.size.label,
      qty: l.qty,
      unitOriginal: l.unitOriginal,
      unitFinal: l.unitFinal,
      lineTotal: l.lineFinal,
      note: l.note.trim(),
    })),
    originalSubtotal: totals.originalSubtotal,
    subtotal: totals.subtotal,
    discountTotal: totals.savings,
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
    .map(
      (l) =>
        `${l.qty} x ${l.name} (${l.size})${l.note ? ` [Note: ${l.note}]` : ''}`,
    )
    .join('; ')
}
