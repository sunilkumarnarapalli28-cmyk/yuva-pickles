'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import useSWR from 'swr'
import { Loader2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCart } from '@/components/cart-provider'
import { useCheckout } from '@/components/checkout-provider'
import { OrderTotals } from '@/components/order-totals'
import { inr } from '@/lib/pricing'
import { buildOrder, newReference, type CustomerDetails, type Region } from '@/lib/orders'
import { manualDeliveryCharge } from '@/lib/shipping'
import { internationalFormUrl, submitIndiaOrder } from '@/lib/submit'
import { indianStates, isPincode, validateIndiaDetails } from '@/lib/validation'
import { countries, isIndia } from '@/lib/countries'
import { integrations } from '@/config/integrations'
import { whatsappUrl } from '@/config/site'
import { cn } from '@/lib/utils'

type Errors = Partial<Record<keyof CustomerDetails, string>>

function validate(region: Region, d: CustomerDetails): Errors {
  if (region === 'india') return validateIndiaDetails(d)
  const e: Errors = {}
  if (d.name.trim().length < 2) e.name = 'Enter your full name'
  if (!/^\+\d{6,16}$/.test(d.phone.replace(/[\s-]/g, ''))) e.phone = 'Include the country code, e.g. +1 555 123 4567'
  if (!countries.includes(d.country) || isIndia(d.country)) e.country = 'Choose your country (use "Deliver in India" for India)'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) e.email = 'Enter a valid email address'
  if (d.address.trim().length < 8) e.address = 'Enter your full delivery address'
  if (d.city.trim().length < 2) e.city = 'Enter your city'
  return e
}

interface RateResponse {
  ok: boolean
  charge: number | null
}

const rateFetcher = async ([url, pin, items]: [string, string, unknown]): Promise<RateResponse> => {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, items }),
  })
  if (!res.ok) throw new Error('rate')
  return res.json()
}

export function CheckoutView() {
  const router = useRouter()
  const { ready, checkoutLines: lines, checkoutTotals: totals, isBuyNow, cancelBuyNow, finishCheckout } = useCart()
  const { region, details, setRegion, setField, setLastOrder, ready: checkoutReady } = useCheckout()
  const [step, setStep] = useState<'details' | 'review'>('details')
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)
  const [serverQuote, setServerQuote] = useState<{ pin: string; charge: number | null } | null>(null)
  const referenceRef = useRef<string | null>(null)

  const pin = details.postal.trim()
  const items = lines.filter((l) => !l.unavailable).map((l) => ({ slug: l.product.slug, sizeId: l.size.id, qty: l.qty, note: l.note.trim() }))
  const live = integrations.shippingRates.enabled && region === 'india' && isPincode(pin) && items.length > 0
  const rate = useSWR(live ? [integrations.shippingRates.endpoint, pin, items] : null, rateFetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })
  const checkingRate = live && !rate.data && !rate.error

  let delivery: number | null | undefined
  if (region !== 'india') delivery = undefined
  else if (serverQuote && serverQuote.pin === pin) delivery = serverQuote.charge
  else if (live) delivery = rate.data ? rate.data.charge : null
  else delivery = manualDeliveryCharge(totals)

  const hasUnavailable = lines.some((l) => l.unavailable)

  if (!ready || !checkoutReady) return <p className="py-10 text-muted-foreground">Loading checkout...</p>

  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed p-12 text-center">
        <h2 className="font-display text-xl font-semibold">Your cart is empty</h2>
        <Button size="lg" className="h-11" render={<Link href="/non-veg-pickles/" />}>
          Browse Pickles
        </Button>
      </div>
    )
  }

  const goReview = () => {
    const found = validate(region, details)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      const first = Object.keys(found)[0]
      requestAnimationFrame(() => document.getElementById(`field-${first}`)?.focus())
      return
    }
    setStep('review')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const place = async () => {
    setSubmitting(true)
    referenceRef.current ??= newReference(region)
    const reference = referenceRef.current
    const deliveryCharge = region === 'india' ? (delivery ?? null) : null

    if (region === 'international') {
      const order = buildOrder({ region, customer: details, lines, totals, deliveryCharge: null, reference })
      const url = internationalFormUrl(order)
      setSubmitting(false)
      setLastOrder({
        order,
        submit: url
          ? { mode: 'handoff' }
          : { mode: 'draft', message: 'The international order form is not connected in this draft, so nothing was sent or saved.' },
        handoffUrl: url ?? undefined,
        buyNow: isBuyNow,
      })
      router.push('/order/')
      return
    }

    const result = await submitIndiaOrder({
      reference,
      customer: details,
      items: items.map(({ slug, sizeId, qty, note }) => ({ slug, sizeId, qty, note })),
      expectedDelivery: deliveryCharge,
    })
    setSubmitting(false)
    if (result.quoteChanged) {
      setServerQuote({ pin, charge: result.quoteChanged.deliveryCharge })
      toast.error(result.message ?? 'The delivery charge changed. Please review it and try again.')
      return
    }
    if (result.mode === 'failed') {
      toast.error(result.message ?? 'Something went wrong. Please try again.')
      return
    }
    const order =
      result.order ?? buildOrder({ region, customer: details, lines, totals, deliveryCharge, reference })
    setLastOrder({ order, submit: result, buyNow: isBuyNow })
    if (result.mode === 'sent') {
      referenceRef.current = null
      finishCheckout(isBuyNow)
    }
    router.push('/order/')
  }

  const field = (
    key: keyof CustomerDetails,
    label: string,
    opts: { type?: string; autoComplete?: string; inputMode?: 'numeric' | 'tel' | 'email'; hint?: string; optional?: boolean } = {},
  ) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`field-${key}`}>
        {label}
        {opts.optional && <span className="font-normal text-muted-foreground"> (if applicable)</span>}
      </Label>
      <Input
        id={`field-${key}`}
        name={key}
        type={opts.type ?? 'text'}
        autoComplete={opts.autoComplete}
        inputMode={opts.inputMode}
        value={details[key]}
        onChange={(e) => setField(key, e.target.value)}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `err-${key}` : opts.hint ? `hint-${key}` : undefined}
        className="h-11"
      />
      {opts.hint && !errors[key] && (
        <p id={`hint-${key}`} className="text-xs text-muted-foreground">{opts.hint}</p>
      )}
      {errors[key] && (
        <p id={`err-${key}`} className="text-xs font-medium text-destructive" role="alert">{errors[key]}</p>
      )}
    </div>
  )

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
      <div className="flex flex-col gap-6">
        <div role="radiogroup" aria-label="Delivery destination" className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/50 p-1">
          {(['india', 'international'] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={region === r}
              onClick={() => {
                setRegion(r)
                setErrors({})
                setStep('details')
              }}
              className={cn(
                'min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                region === r ? 'bg-background shadow-xs ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {r === 'india' ? 'Deliver in India' : 'Deliver outside India'}
            </button>
          ))}
        </div>

        {isBuyNow && (
          <p className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-secondary/60 p-3 text-sm">
            <span>You are buying this item on its own. Your cart is untouched.</span>
            <Button variant="link" className="h-auto p-0" onClick={cancelBuyNow}>Use my full cart instead</Button>
          </p>
        )}

        {hasUnavailable && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            Some items in your cart are sold out and will not be included.{' '}
            <Link href="/cart/" className="font-semibold underline">Edit cart</Link>
          </p>
        )}

        {step === 'details' ? (
          <form
            className="flex flex-col gap-6"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              goReview()
            }}
          >
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 font-display text-xl font-semibold">Your details</legend>
              {field('name', 'Full name', { autoComplete: 'name' })}
              {field('phone', region === 'india' ? 'Mobile number' : 'Mobile number with country code', {
                type: 'tel',
                inputMode: 'tel',
                autoComplete: 'tel',
                hint: region === 'india' ? '10-digit number, used for WhatsApp updates' : 'Example: +44 7700 900123',
              })}
              <div className="sm:col-span-2">{field('email', 'Email', { type: 'email', inputMode: 'email', autoComplete: 'email' })}</div>
            </fieldset>

            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 font-display text-xl font-semibold">Delivery address</legend>
              {region === 'international' && (
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <Label htmlFor="field-country">Country</Label>
                  <select
                    id="field-country"
                    name="country"
                    value={details.country}
                    onChange={(e) => setField('country', e.target.value)}
                    aria-invalid={Boolean(errors.country)}
                    autoComplete="country-name"
                    className="h-11 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <option value="">Select country</option>
                    {countries.filter((c) => !isIndia(c)).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  {errors.country && <p className="text-xs font-medium text-destructive" role="alert">{errors.country}</p>}
                </div>
              )}
              <div className="sm:col-span-2">{field('address', 'Full address', { autoComplete: 'street-address', hint: 'House or flat number, street, area, landmark' })}</div>
              {field('city', 'City', { autoComplete: 'address-level2' })}
              {region === 'india' ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="field-state">State</Label>
                  <select
                    id="field-state"
                    name="state"
                    value={details.state}
                    onChange={(e) => setField('state', e.target.value)}
                    aria-invalid={Boolean(errors.state)}
                    autoComplete="address-level1"
                    className="h-11 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <option value="">Select state</option>
                    {indianStates.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  {errors.state && <p className="text-xs font-medium text-destructive" role="alert">{errors.state}</p>}
                </div>
              ) : (
                field('state', 'State or province', { optional: true, autoComplete: 'address-level1' })
              )}
              {region === 'india'
                ? field('postal', 'PIN code', { inputMode: 'numeric', autoComplete: 'postal-code' })
                : field('postal', 'Postal code', { optional: true, autoComplete: 'postal-code' })}
            </fieldset>

            <Button type="submit" size="lg" className="h-12 text-base">
              Review your order
            </Button>
          </form>
        ) : (
          <div className="flex flex-col gap-6">
            <section aria-labelledby="review-items" className="rounded-xl border bg-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="review-items" className="font-display text-xl font-semibold">Items</h2>
                <Button variant="link" render={<Link href="/cart/" />}>Edit cart</Button>
              </div>
              <ul className="flex flex-col divide-y">
                {lines.filter((l) => !l.unavailable).map((l) => (
                  <li key={l.key} className="flex flex-col gap-1 py-3 text-sm first:pt-0 last:pb-0">
                    <div className="flex justify-between gap-3">
                      <span className="font-medium">{l.qty} x {l.product.name} ({l.size.label})</span>
                      <span className="font-semibold">{inr(l.lineFinal)}</span>
                    </div>
                    {l.note.trim() && <p className="text-muted-foreground">Note: {l.note.trim()}</p>}
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="review-address" className="rounded-xl border bg-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="review-address" className="font-display text-xl font-semibold">Delivery details</h2>
                <Button variant="link" onClick={() => setStep('details')}>Edit details</Button>
              </div>
              <address className="text-sm not-italic leading-relaxed">
                <strong>{details.name}</strong><br />
                {details.phone} &middot; {details.email}<br />
                {details.address}<br />
                {details.city}{details.state ? `, ${details.state}` : ''}{details.postal ? ` ${details.postal}` : ''}<br />
                {region === 'india' ? 'India' : details.country}
              </address>
            </section>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" size="lg" className="h-12" onClick={() => setStep('details')} disabled={submitting}>
                Back
              </Button>
              <Button size="lg" className="h-12 flex-1 text-base" onClick={place} disabled={submitting || totals.count === 0 || checkingRate}>
                {(submitting || checkingRate) && <Loader2Icon className="animate-spin" />}
                {checkingRate ? 'Checking delivery charge...' : region === 'india' ? 'Submit order request' : 'Submit international request'}
              </Button>
            </div>
          </div>
        )}
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 font-display text-lg font-semibold">Order summary</h2>
          <ul className="mb-4 flex flex-col gap-1.5 text-sm text-muted-foreground">
            {lines.filter((l) => !l.unavailable).map((l) => (
              <li key={l.key} className="flex justify-between gap-3">
                <span>{l.qty} x {l.product.name} ({l.size.label})</span>
                <span>{inr(l.lineFinal)}</span>
              </li>
            ))}
          </ul>
          <OrderTotals totals={totals} delivery={delivery} showTotal />
          {checkingRate && <p className="mt-3 text-xs text-muted-foreground">Checking the delivery charge for PIN {pin}...</p>}
          {region === 'india' && !checkingRate && delivery === null && (
            <p className="mt-3 text-xs text-muted-foreground">
              Sunil confirms the delivery charge after you submit. You can pay once the final total is confirmed.
            </p>
          )}
          {region === 'international' && (
            <p className="mt-3 rounded-lg bg-secondary/60 p-3 text-sm">
              We&apos;ll confirm the cargo delivery charge and send your full total and payment link on WhatsApp.
            </p>
          )}
        </div>
        <Button
          variant="outline"
          className="h-10"
          render={<a href={whatsappUrl('Hi YUVA, I need help with my order.')} target="_blank" rel="noopener noreferrer" />}
        >
          Questions? Chat on WhatsApp
        </Button>
      </aside>
    </div>
  )
}
