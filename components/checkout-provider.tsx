'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { emptyDetails, type CustomerDetails, type Region, type StoredOrder } from '@/lib/orders'

interface CheckoutState {
  region: Region
  details: CustomerDetails
  lastOrder: StoredOrder | null
}

const STORAGE_KEY = 'yuva-checkout-v1'

interface CheckoutContextValue extends CheckoutState {
  ready: boolean
  setRegion: (region: Region) => void
  setField: (field: keyof CustomerDetails, value: string) => void
  setLastOrder: (order: StoredOrder | null) => void
}

const CheckoutContext = createContext<CheckoutContextValue | null>(null)

export function CheckoutProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<CheckoutState>({
    region: 'india',
    details: emptyDetails,
    lastOrder: null,
  })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY)
      if (raw) {
        const saved = JSON.parse(raw) as Partial<CheckoutState>
        setState({
          region: saved.region === 'international' ? 'international' : 'india',
          details: { ...emptyDetails, ...(saved.details ?? {}) },
          lastOrder: saved.lastOrder ?? null,
        })
      }
    } catch {
      /* ignore */
    }
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* ignore */
    }
  }, [state, ready])

  const setRegion = useCallback((region: Region) => setState((s) => ({ ...s, region })), [])
  const setField = useCallback(
    (field: keyof CustomerDetails, value: string) =>
      setState((s) => ({ ...s, details: { ...s.details, [field]: value } })),
    [],
  )
  const setLastOrder = useCallback((lastOrder: StoredOrder | null) => setState((s) => ({ ...s, lastOrder })), [])

  const value = useMemo(
    () => ({ ...state, ready, setRegion, setField, setLastOrder }),
    [state, ready, setRegion, setField, setLastOrder],
  )
  return <CheckoutContext.Provider value={value}>{children}</CheckoutContext.Provider>
}

export function useCheckout() {
  const ctx = useContext(CheckoutContext)
  if (!ctx) throw new Error('useCheckout must be used inside CheckoutProvider')
  return ctx
}
