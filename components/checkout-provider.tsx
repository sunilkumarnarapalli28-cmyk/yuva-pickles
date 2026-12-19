'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { HOME_COUNTRY, isIndia, isKnownCountry } from '@/lib/countries'
import { emptyDetails, type CustomerDetails, type Region, type StoredOrder } from '@/lib/orders'

interface CheckoutState {
  details: CustomerDetails
  lastOrder: StoredOrder | null
}

const STORAGE_KEY = 'yuva-checkout-v1'

interface CheckoutContextValue extends CheckoutState {
  ready: boolean
  region: Region
  setCountry: (country: string) => void
  setField: (field: Exclude<keyof CustomerDetails, 'country'>, value: string) => void
  setLastOrder: (order: StoredOrder | null) => void
}

const CheckoutContext = createContext<CheckoutContextValue | null>(null)

export function CheckoutProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<CheckoutState>({
    details: { ...emptyDetails, country: HOME_COUNTRY },
    lastOrder: null,
  })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY)
      if (raw) {
        const saved = JSON.parse(raw) as Partial<CheckoutState> & { region?: Region }
        const details = { ...emptyDetails, ...saved.details }
        const country = saved.region === 'india' || !isKnownCountry(details.country)
          ? HOME_COUNTRY
          : details.country

        setState({
          details: { ...details, country },
          lastOrder: saved.lastOrder ?? null,
        })
      }
    } catch {
      /* Continue with the default checkout state. */
    }
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return

    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* Checkout remains usable when session storage is unavailable. */
    }
  }, [state, ready])

  const setCountry = useCallback((country: string) => {
    if (!isKnownCountry(country)) return

    setState((current) => {
      if (current.details.country === country) return current

      return {
        ...current,
        details: {
          ...current.details,
          country,
          address: '',
          city: '',
          state: '',
          postal: '',
        },
      }
    })
  }, [])

  const setField = useCallback(
    (field: Exclude<keyof CustomerDetails, 'country'>, value: string) =>
      setState((current) => ({
        ...current,
        details: { ...current.details, [field]: value },
      })),
    [],
  )

  const setLastOrder = useCallback(
    (lastOrder: StoredOrder | null) => setState((current) => ({ ...current, lastOrder })),
    [],
  )

  const region = isIndia(state.details.country) ? 'india' : 'international'

  const value = useMemo<CheckoutContextValue>(
    () => ({ ...state, region, ready, setCountry, setField, setLastOrder }),
    [state, region, ready, setCountry, setField, setLastOrder],
  )

  return <CheckoutContext.Provider value={value}>{children}</CheckoutContext.Provider>
}

export function useCheckout() {
  const ctx = useContext(CheckoutContext)
  if (!ctx) throw new Error('useCheckout must be used inside CheckoutProvider')
  return ctx
}