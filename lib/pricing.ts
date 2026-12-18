import { discountRules, type PackSize, type Product } from '../data/catalog'

export const inr = (amount: number) => `₹${amount.toLocaleString('en-IN')}`

export function discountPercentFor(product: Product): number {
  return discountRules[product.category] ?? 0
}

export interface Price {
  original: number
  final: number
  percentOff: number
}

/** Discount applies to available sizes only; sold-out sizes show full price. */
export function priceOf(product: Product, size: PackSize): Price {
  const percentOff = size.available ? discountPercentFor(product) : 0
  const final = percentOff ? Math.round((size.price * (100 - percentOff)) / 100) : size.price
  return { original: size.price, final, percentOff }
}

export function startingPrice(product: Product): Price {
  const pool = product.sizes.some((s) => s.available)
    ? product.sizes.filter((s) => s.available)
    : product.sizes
  return pool
    .map((s) => priceOf(product, s))
    .reduce((lowest, p) => (p.final < lowest.final ? p : lowest))
}

export const isAvailable = (product: Product) => product.sizes.some((s) => s.available)

export interface ResolvedLine {
  key: string
  product: Product
  size: PackSize
  qty: number
  note: string
  unitOriginal: number
  unitFinal: number
  percentOff: number
  lineOriginal: number
  lineFinal: number
  unavailable: boolean
}

export function resolveLine(
  product: Product,
  size: PackSize,
  qty: number,
  note: string,
  key: string,
): ResolvedLine {
  const price = priceOf(product, size)
  return {
    key,
    product,
    size,
    qty,
    note,
    unitOriginal: price.original,
    unitFinal: price.final,
    percentOff: price.percentOff,
    lineOriginal: price.original * qty,
    lineFinal: price.final * qty,
    unavailable: !size.available,
  }
}

export interface Totals {
  count: number
  subtotal: number
  originalSubtotal: number
  savings: number
  grams: number
}

export function totalsOf(lines: ResolvedLine[]): Totals {
  const active = lines.filter((l) => !l.unavailable)
  const subtotal = active.reduce((sum, l) => sum + l.lineFinal, 0)
  const originalSubtotal = active.reduce((sum, l) => sum + l.lineOriginal, 0)
  return {
    count: active.reduce((sum, l) => sum + l.qty, 0),
    subtotal,
    originalSubtotal,
    savings: originalSubtotal - subtotal,
    grams: active.reduce((sum, l) => sum + l.size.grams * l.qty, 0),
  }
}
