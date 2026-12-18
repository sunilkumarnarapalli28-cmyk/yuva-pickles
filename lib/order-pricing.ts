import { getProduct } from '../data/catalog'
import { siteConfig } from '../config/site'
import { resolveLine, totalsOf, type ResolvedLine, type Totals } from './pricing'

/** What the browser is allowed to say about an item. Prices are never accepted from it. */
export interface OrderItemInput {
  slug: string
  sizeId: string
  qty: number
  note?: string
}

export type PricedItems =
  | { ok: true; lines: ResolvedLine[]; totals: Totals }
  | { ok: false; error: string }

const MAX_LINES = 30

/** Prices every item from the catalog. Used by the Worker as the source of truth. */
export function priceItems(raw: unknown): PricedItems {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) {
    return { ok: false, error: 'Your cart is empty or has too many items.' }
  }
  const seen = new Set<string>()
  const lines: ResolvedLine[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') return { ok: false, error: 'Invalid cart item.' }
    const { slug, sizeId, qty, note } = item as Record<string, unknown>
    if (typeof slug !== 'string' || typeof sizeId !== 'string') return { ok: false, error: 'Invalid cart item.' }
    const product = getProduct(slug)
    const size = product?.sizes.find((s) => s.id === sizeId)
    if (!product || !size) return { ok: false, error: 'An item in your cart is no longer sold.' }
    if (!size.available) return { ok: false, error: `${product.name} (${size.label}) is sold out.` }
    if (!Number.isInteger(qty) || (qty as number) < 1 || (qty as number) > siteConfig.limits.maxQuantityPerLine) {
      return { ok: false, error: `Quantity must be between 1 and ${siteConfig.limits.maxQuantityPerLine}.` }
    }
    const key = `${slug}::${sizeId}`
    if (seen.has(key)) return { ok: false, error: 'The same item appears twice in your cart.' }
    seen.add(key)
    const cleanNote = typeof note === 'string' ? note.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 300) : ''
    lines.push(resolveLine(product, size, qty as number, cleanNote, key))
  }
  return { ok: true, lines, totals: totalsOf(lines) }
}
