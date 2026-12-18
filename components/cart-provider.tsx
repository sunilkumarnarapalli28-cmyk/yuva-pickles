'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react'
import { getProduct } from '@/data/catalog'
import { siteConfig } from '@/config/site'
import { resolveLine, totalsOf, type ResolvedLine, type Totals } from '@/lib/pricing'

interface CartLine {
  key: string
  slug: string
  sizeId: string
  qty: number
  note: string
}

type Action =
  | { type: 'load'; lines: CartLine[] }
  | { type: 'add'; slug: string; sizeId: string; qty: number }
  | { type: 'qty'; key: string; qty: number }
  | { type: 'note'; key: string; note: string }
  | { type: 'size'; key: string; sizeId: string }
  | { type: 'remove'; key: string }
  | { type: 'clear' }

const STORAGE_KEY = 'yuva-cart-v1'
const MAX = siteConfig.limits.maxQuantityPerLine
const clamp = (n: number) => Math.min(MAX, Math.max(1, Math.floor(n) || 1))
const keyOf = (slug: string, sizeId: string) => `${slug}::${sizeId}`

function reducer(state: CartLine[], action: Action): CartLine[] {
  switch (action.type) {
    case 'load':
      return action.lines
    case 'add': {
      const key = keyOf(action.slug, action.sizeId)
      const existing = state.find((l) => l.key === key)
      if (existing) {
        return state.map((l) => (l.key === key ? { ...l, qty: clamp(l.qty + action.qty) } : l))
      }
      return [...state, { key, slug: action.slug, sizeId: action.sizeId, qty: clamp(action.qty), note: '' }]
    }
    case 'qty':
      return state.map((l) => (l.key === action.key ? { ...l, qty: clamp(action.qty) } : l))
    case 'note':
      return state.map((l) => (l.key === action.key ? { ...l, note: action.note.slice(0, 300) } : l))
    case 'size': {
      const line = state.find((l) => l.key === action.key)
      if (!line) return state
      const newKey = keyOf(line.slug, action.sizeId)
      if (newKey === line.key) return state
      const other = state.find((l) => l.key === newKey)
      if (other) {
        return state
          .filter((l) => l.key !== line.key)
          .map((l) =>
            l.key === newKey
              ? { ...l, qty: clamp(l.qty + line.qty), note: l.note || line.note }
              : l,
          )
      }
      return state.map((l) => (l.key === line.key ? { ...l, key: newKey, sizeId: action.sizeId } : l))
    }
    case 'remove':
      return state.filter((l) => l.key !== action.key)
    case 'clear':
      return []
  }
}

function parseStored(raw: string | null): CartLine[] {
  if (!raw) return []
  try {
    const data = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    return data
      .filter((l) => l && typeof l.slug === 'string' && typeof l.sizeId === 'string')
      .map((l) => ({
        key: keyOf(l.slug, l.sizeId),
        slug: l.slug as string,
        sizeId: l.sizeId as string,
        qty: clamp(Number(l.qty)),
        note: typeof l.note === 'string' ? l.note.slice(0, 300) : '',
      }))
  } catch {
    return []
  }
}

const BUY_NOW_KEY = 'yuva-buynow-v1'

function parseBuyNow(raw: string | null): CartLine | null {
  if (!raw) return null
  try {
    const l = JSON.parse(raw)
    if (!l || typeof l.slug !== 'string' || typeof l.sizeId !== 'string') return null
    return {
      key: keyOf(l.slug, l.sizeId),
      slug: l.slug,
      sizeId: l.sizeId,
      qty: clamp(Number(l.qty)),
      note: typeof l.note === 'string' ? l.note.slice(0, 300) : '',
    }
  } catch {
    return null
  }
}

interface CartContextValue {
  ready: boolean
  lines: ResolvedLine[]
  totals: Totals
  /** What checkout will order: the Buy Now item alone when set, otherwise the whole cart. */
  checkoutLines: ResolvedLine[]
  checkoutTotals: Totals
  isBuyNow: boolean
  startBuyNow: (slug: string, sizeId: string, qty: number, note?: string) => void
  updateBuyNow: (changes: { qty?: number; note?: string }) => void
  cancelBuyNow: () => void
  /** Clears whatever the last checkout ordered: the Buy Now item, or the cart. */
  finishCheckout: (wasBuyNow: boolean) => void
  add: (slug: string, sizeId: string, qty: number) => void
  setQty: (key: string, qty: number) => void
  setNote: (key: string, note: string) => void
  setSize: (key: string, sizeId: string) => void
  remove: (key: string) => void
  clear: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [raw, dispatch] = useReducer(reducer, [])
  const [ready, setReady] = useState(false)
  const [buyNow, setBuyNow] = useState<CartLine | null>(null)

  useEffect(() => {
    try {
      dispatch({ type: 'load', lines: parseStored(localStorage.getItem(STORAGE_KEY)) })
      setBuyNow(parseBuyNow(sessionStorage.getItem(BUY_NOW_KEY)))
    } catch {
      /* storage unavailable: start with an empty cart */
    }
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    try {
      if (buyNow) sessionStorage.setItem(BUY_NOW_KEY, JSON.stringify(buyNow))
      else sessionStorage.removeItem(BUY_NOW_KEY)
    } catch {
      /* ignore */
    }
  }, [buyNow, ready])

  useEffect(() => {
    if (!ready) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(raw))
    } catch {
      /* ignore */
    }
  }, [raw, ready])

  const lines = useMemo(() => {
    const resolved: ResolvedLine[] = []
    for (const l of raw) {
      const product = getProduct(l.slug)
      const size = product?.sizes.find((s) => s.id === l.sizeId)
      if (product && size) resolved.push(resolveLine(product, size, l.qty, l.note, l.key))
    }
    return resolved
  }, [raw])

  const totals = useMemo(() => totalsOf(lines), [lines])

  const add = useCallback((slug: string, sizeId: string, qty: number) => dispatch({ type: 'add', slug, sizeId, qty }), [])
  const setQty = useCallback((key: string, qty: number) => dispatch({ type: 'qty', key, qty }), [])
  const setNote = useCallback((key: string, note: string) => dispatch({ type: 'note', key, note }), [])
  const setSize = useCallback((key: string, sizeId: string) => dispatch({ type: 'size', key, sizeId }), [])
  const remove = useCallback((key: string) => dispatch({ type: 'remove', key }), [])
  const clear = useCallback(() => dispatch({ type: 'clear' }), [])

  const checkoutLines = useMemo(() => {
    if (!buyNow) return lines
    const product = getProduct(buyNow.slug)
    const size = product?.sizes.find((s) => s.id === buyNow.sizeId)
    return product && size ? [resolveLine(product, size, buyNow.qty, buyNow.note, buyNow.key)] : []
  }, [buyNow, lines])
  const checkoutTotals = useMemo(() => (buyNow ? totalsOf(checkoutLines) : totals), [buyNow, checkoutLines, totals])

  const startBuyNow = useCallback(
    (slug: string, sizeId: string, qty: number, note = '') =>
      setBuyNow({ key: keyOf(slug, sizeId), slug, sizeId, qty: clamp(qty), note: note.slice(0, 300) }),
    [],
  )
  const updateBuyNow = useCallback(
    (changes: { qty?: number; note?: string }) =>
      setBuyNow((b) =>
        b
          ? {
              ...b,
              qty: changes.qty === undefined ? b.qty : clamp(changes.qty),
              note: changes.note === undefined ? b.note : changes.note.slice(0, 300),
            }
          : b,
      ),
    [],
  )
  const cancelBuyNow = useCallback(() => setBuyNow(null), [])
  const finishCheckout = useCallback((wasBuyNow: boolean) => {
    if (wasBuyNow) setBuyNow(null)
    else dispatch({ type: 'clear' })
  }, [])

  const value = useMemo(
    () => ({
      ready,
      lines,
      totals,
      checkoutLines,
      checkoutTotals,
      isBuyNow: buyNow !== null,
      startBuyNow,
      updateBuyNow,
      cancelBuyNow,
      finishCheckout,
      add,
      setQty,
      setNote,
      setSize,
      remove,
      clear,
    }),
    [ready, lines, totals, checkoutLines, checkoutTotals, buyNow, startBuyNow, updateBuyNow, cancelBuyNow, finishCheckout, add, setQty, setNote, setSize, remove, clear],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
