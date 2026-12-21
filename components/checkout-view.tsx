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
import { Textarea } from '@/components/ui/textarea'
import { useCart } from '@/components/cart-provider'
import { useCheckout } from '@/components/checkout-provider'
import { OrderTotals } from '@/components/order-totals'
import { inr } from '@/lib/pricing'
import { buildOrder, newReference, privateOrderPath, REFERENCE_PATTERN, type CustomerDetails, type Region } from '@/lib/orders'
import { deliveryServices, manualDeliveryCharge, type DeliveryService } from '@/lib/shipping'
import { submitIndiaOrder } from '@/lib/submit'
import { indianStates, isPincode, validateIndiaDetails } from '@/lib/validation'
import { countries } from '@/lib/countries'
import { internationalMobile } from '@/lib/phone'
import { integrations } from '@/config/integrations'
import { whatsappUrl } from '@/config/site'

type Errors = Partial<Record<keyof CustomerDetails, string>>

interface OrderAttempt {
  fingerprint: string
  reference: string
  trackingToken: string
}

const attemptStorageKey = (region: Region) => `yuva-${region}-attempt-v1`

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function readOrderAttempt(region: Region): OrderAttempt | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(attemptStorageKey(region)) ?? 'null')
    if (
      /^[a-f0-9]{64}$/.test(saved?.fingerprint) &&
      REFERENCE_PATTERN.test(saved?.reference) &&
      saved.reference.startsWith(region === 'india' ? 'YUVA-IN-' : 'YUVA-INTL-') &&
      /^[a-f0-9]{64}$/.test(saved?.trackingToken)
    ) {
      return saved
    }
  } catch {
    // Retry remains available in the current checkout.
  }
  return null
}

function saveOrderAttempt(region: Region, attempt: OrderAttempt | null) {
  try {
    if (attempt) sessionStorage.setItem(attemptStorageKey(region), JSON.stringify(attempt))
    else sessionStorage.removeItem(attemptStorageKey(region))
  } catch {
    // Retry remains available in the current checkout.
  }
}

async function prepareOrderAttempt(region: Region, payload: unknown, pending: OrderAttempt | null) {
  const input = new TextEncoder().encode(JSON.stringify(payload))
  const fingerprint = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', input)))
  const previous = pending ?? readOrderAttempt(region)
  const attempt = previous?.fingerprint === fingerprint ? previous : {
    fingerprint,
    reference: newReference(region),
    trackingToken: hex(crypto.getRandomValues(new Uint8Array(32))),
  }
  saveOrderAttempt(region, attempt)
  return attempt
}

function validate(region: Region, details: CustomerDetails): Errors {
  if (region === 'india') return validateIndiaDetails(details)

  const errors: Errors = {}
  if (details.name.trim().length < 2) errors.name = 'Enter your full name'
  if (!internationalMobile(details.phone)) {
    errors.phone = 'Include the country code, e.g. +1 555 123 4567'
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) {
    errors.email = 'Enter a valid email address'
  }
  if (details.address.trim().length < 8) errors.address = 'Enter your full delivery address'
  if (details.city.trim().length < 2) errors.city = 'Enter your city'
  return errors
}

interface RateResponse {
  ok: boolean
  charge: number | null
  options?: Record<DeliveryService, { charge: number | null }>
}

async function rateFetcher([url, pin, items]: [string, string, unknown]): Promise<RateResponse> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, items, includeOptions: true }),
  })

  if (!response.ok) throw new Error('Could not get a delivery quote')
  return response.json()
}

export function CheckoutView() {
  const router = useRouter()
  const {
    ready,
    checkoutLines: lines,
    checkoutTotals: totals,
    isBuyNow,
    updateBuyNow,
    setNote,
    cancelBuyNow,
    finishCheckout,
  } = useCart()
  const { region, details, setCountry, setField, setLastOrder, ready: checkoutReady } =
    useCheckout()

  const [step, setStep] = useState<'details' | 'review'>('details')
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)
  const [deliveryService, setDeliveryService] = useState<DeliveryService>('surface')
  const [serverQuote, setServerQuote] = useState<{
    key: string
    service: DeliveryService
    charge: number | null
  } | null>(null)
  const indiaAttemptRef = useRef<OrderAttempt | null>(null)
  const internationalAttemptRef = useRef<OrderAttempt | null>(null)
  const orderSubmitting = useRef(false)
  const [whatsappConsent, setWhatsappConsent] = useState(false)
  const [indiaWhatsAppConsent, setIndiaWhatsAppConsent] = useState(false)

  const pin = details.postal.trim()
  const availableLines = lines.filter((line) => !line.unavailable)
  const shippingItems = availableLines.map((line) => ({
    slug: line.product.slug,
    sizeId: line.size.id,
    qty: line.qty,
  }))

  const live =
    integrations.shippingRates.enabled &&
    region === 'india' &&
    isPincode(pin) &&
    shippingItems.length > 0

  const rate = useSWR(
    live ? [integrations.shippingRates.endpoint, pin, shippingItems] : null,
    rateFetcher,
    { revalidateOnFocus: false, shouldRetryOnError: false },
  )
  const checkingRate = live && !rate.data && !rate.error

  const quoteKey = JSON.stringify([pin, shippingItems])
  const updatedQuote = serverQuote?.key === quoteKey ? serverQuote : null
  const surface = rate.data?.options?.surface.charge ?? rate.data?.charge ?? null
  const express = rate.data?.options?.express.charge ?? null
  const charges = {
    surface: updatedQuote?.service === 'surface' ? updatedQuote.charge : surface,
    express: updatedQuote?.service === 'express' ? updatedQuote.charge : express,
  }

  let delivery: number | null
  if (region !== 'india') delivery = null
  else if (live) delivery = charges[deliveryService]
  else if (deliveryService === 'express') delivery = null
  else delivery = manualDeliveryCharge(totals)

  const expressUnavailable = region === 'india' && deliveryService === 'express' && delivery === null
  const hasUnavailable = lines.some((line) => line.unavailable)

  if (!ready || !checkoutReady) {
    return <p className="py-10 text-muted-foreground">Loading checkout...</p>
  }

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

    const [firstError] = Object.keys(found)
    if (firstError) {
      requestAnimationFrame(() => document.getElementById(`field-${firstError}`)?.focus())
      return
    }

    setStep('review')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const placeInternational = async () => {
    if (orderSubmitting.current) return
    if (!whatsappConsent) {
      toast.error('Please agree to receive the quote on WhatsApp.')
      document.getElementById('whatsapp-consent')?.focus()
      return
    }

    orderSubmitting.current = true
    setSubmitting(true)
    let placed = false

    try {
      const payload = {
        customer: details,
        items: availableLines.map((line, index) => ({
          ...shippingItems[index],
          note: line.note.trim(),
        })),
        whatsappConsent,
      }
      const attempt = await prepareOrderAttempt('international', payload, internationalAttemptRef.current)
      internationalAttemptRef.current = attempt

      const response = await fetch('/api/international/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          reference: attempt.reference,
          trackingToken: attempt.trackingToken,
        }),
      })
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean
        error?: string
        code?: string
        tracking?: { reference: string }
      } | null

      if (!response.ok || !result?.ok || result.tracking?.reference !== attempt.reference) {
        if (response.status === 409 && result?.code === 'reference_conflict') {
          internationalAttemptRef.current = null
          saveOrderAttempt('international', null)
        }
        toast.error(result?.error ?? 'We could not confirm your request. Please try again.')
        return
      }

      placed = true
      saveOrderAttempt('international', null)
      internationalAttemptRef.current = null
      finishCheckout(isBuyNow)
      router.replace(privateOrderPath(attempt.reference, attempt.trackingToken))
    } catch {
      toast.error('We could not confirm your request. Please try again.')
    } finally {
      if (!placed) {
        orderSubmitting.current = false
        setSubmitting(false)
      }
    }
  }

  const place = async () => {
    if (region === 'international') {
      await placeInternational()
      return
    }

    if (orderSubmitting.current) return
    orderSubmitting.current = true
    setSubmitting(true)
    let placed = false

    try {
      const payload = {
        customer: details,
        items: availableLines.map((line, index) => ({
          ...shippingItems[index],
          note: line.note.trim(),
        })),
        deliveryService,
        whatsappConsent: indiaWhatsAppConsent,
      }
      const attempt = await prepareOrderAttempt('india', payload, indiaAttemptRef.current)
      indiaAttemptRef.current = attempt
      const result = await submitIndiaOrder({
        ...payload,
        reference: attempt.reference,
        trackingToken: attempt.trackingToken,
        expectedDelivery: delivery,
      })

      if (result.quoteChanged) {
        setServerQuote({ key: quoteKey, service: deliveryService, charge: result.quoteChanged.deliveryCharge })
        toast.error(result.message ?? 'The delivery charge changed. Please review it and try again.')
        return
      }

      if (result.mode === 'failed') {
        if (result.referenceConflict) {
          indiaAttemptRef.current = null
          saveOrderAttempt('india', null)
        }
        toast.error(result.message ?? 'Something went wrong. Please try again.')
        return
      }

      const order = result.order ?? buildOrder({
        region, customer: details, lines, totals, deliveryCharge: delivery,
        deliveryService, reference: attempt.reference,
      })
      const trackingUrl = result.mode === 'sent' && result.trackingSaved
        ? privateOrderPath(order.reference, attempt.trackingToken)
        : undefined
      setLastOrder({ order, submit: result, trackingUrl, buyNow: isBuyNow })

      if (result.mode === 'sent') {
        indiaAttemptRef.current = null
        saveOrderAttempt('india', null)
        finishCheckout(isBuyNow)
      }

      placed = true
      router.replace(trackingUrl ?? '/order/')
    } catch {
      toast.error('We could not confirm your order. Please try again.')
    } finally {
      if (!placed) {
        orderSubmitting.current = false
        setSubmitting(false)
      }
    }
  }

  const field = (
    key: Exclude<keyof CustomerDetails, 'country'>,
    label: string,
    options: {
      type?: string
      autoComplete?: string
      inputMode?: 'numeric' | 'tel' | 'email'
      hint?: string
      optional?: boolean
    } = {},
  ) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`field-${key}`}>
        {label}
        {options.optional && (
          <span className="font-normal text-muted-foreground"> (if applicable)</span>
        )}
      </Label>
      <Input
        id={`field-${key}`}
        name={key}
        type={options.type ?? 'text'}
        autoComplete={options.autoComplete}
        inputMode={options.inputMode}
        value={details[key]}
        onChange={(event) => setField(key, event.target.value)}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `err-${key}` : options.hint ? `hint-${key}` : undefined}
        className="h-11"
      />
      {options.hint && !errors[key] && (
        <p id={`hint-${key}`} className="text-xs text-muted-foreground">{options.hint}</p>
      )}
      {errors[key] && (
        <p id={`err-${key}`} className="text-xs font-medium text-destructive" role="alert">
          {errors[key]}
        </p>
      )}
    </div>
  )

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
      <div className="flex flex-col gap-6">
        {isBuyNow && (
          <p className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-secondary/60 p-3 text-sm">
            <span>You are buying this item on its own. Your cart is untouched.</span>
            <Button variant="link" className="h-auto p-0" onClick={cancelBuyNow}>
              Use my full cart instead
            </Button>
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
            onSubmit={(event) => {
              event.preventDefault()
              goReview()
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="field-country">Country</Label>
              <select
                id="field-country"
                name="country"
                value={details.country}
                autoComplete="country-name"
                onChange={(event) => {
                  setCountry(event.target.value)
                  setErrors({})
                  setServerQuote(null)
                  setDeliveryService('surface')
                  setWhatsappConsent(false)
                }}
                className="h-11 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {countries.map((country) => (
                  <option key={country} value={country}>{country}</option>
                ))}
              </select>
            </div>

            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 font-display text-xl font-semibold">Your details</legend>
              {field('name', 'Full name', { autoComplete: 'name' })}
              {field('phone', region === 'india' ? 'Mobile number' : 'WhatsApp number with country code', {
                type: 'tel',
                inputMode: 'tel',
                autoComplete: 'tel',
                hint: region === 'india' ? '10-digit Indian mobile number' : 'Example: +44 7700 900123',
              })}
              <div className="sm:col-span-2">
                {field('email', 'Email', { type: 'email', inputMode: 'email', autoComplete: 'email' })}
              </div>
            </fieldset>

            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 font-display text-xl font-semibold">Delivery address</legend>
              <div className="sm:col-span-2">
                {field('address', 'Full address', {
                  autoComplete: 'street-address',
                  hint: 'House or flat number, street, area, landmark',
                })}
              </div>
              {field('city', 'City', { autoComplete: 'address-level2' })}

              {region === 'india' ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="field-state">State</Label>
                  <select
                    id="field-state"
                    name="state"
                    value={details.state}
                    onChange={(event) => setField('state', event.target.value)}
                    aria-invalid={Boolean(errors.state)}
                    aria-describedby={errors.state ? 'err-state' : undefined}
                    autoComplete="address-level1"
                    className="h-11 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <option value="">Select state</option>
                    {indianStates.map((state) => (
                      <option key={state} value={state}>{state}</option>
                    ))}
                  </select>
                  {errors.state && (
                    <p id="err-state" className="text-xs font-medium text-destructive" role="alert">{errors.state}</p>
                  )}
                </div>
              ) : (
                field('state', 'State or province', { optional: true, autoComplete: 'address-level1' })
              )}

              {region === 'india'
                ? field('postal', 'PIN code', { inputMode: 'numeric', autoComplete: 'postal-code' })
                : field('postal', 'Postal code', { optional: true, autoComplete: 'postal-code' })}
            </fieldset>

            {availableLines.length > 0 && (
              <fieldset className="grid gap-4">
                <legend className="mb-3 font-display text-xl font-semibold">
                  Special requirements{' '}
                  <span className="text-sm font-normal text-muted-foreground">(optional)</span>
                </legend>
                {availableLines.map((line) => (
                  <div key={line.key} className="flex flex-col gap-1.5">
                    <Label htmlFor={`checkout-note-${line.key}`}>
                      {line.product.name} ({line.size.label})
                    </Label>
                    <Textarea
                      id={`checkout-note-${line.key}`}
                      value={line.note}
                      maxLength={300}
                      rows={2}
                      placeholder="For example: less spicy or pack separately"
                      onChange={(event) => {
                        const note = event.target.value
                        if (isBuyNow) updateBuyNow({ note })
                        else setNote(line.key, note)
                      }}
                    />
                  </div>
                ))}
              </fieldset>
            )}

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
                {availableLines.map((line) => (
                  <li key={line.key} className="flex flex-col gap-1 py-3 text-sm first:pt-0 last:pb-0">
                    <div className="flex justify-between gap-3">
                      <span>{line.qty} x {line.product.name} ({line.size.label})</span>
                      <span className="font-semibold">{inr(line.lineFinal)}</span>
                    </div>
                    {line.note.trim() && (
                      <span className="text-muted-foreground">Note: {line.note.trim()}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="review-address" className="rounded-xl border bg-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="review-address" className="font-display text-xl font-semibold">Delivery details</h2>
                <Button variant="link" onClick={() => setStep('details')} disabled={submitting}>
                  Edit details
                </Button>
              </div>
              <address className="text-sm not-italic leading-relaxed">
                <strong>{details.name}</strong><br />
                {details.phone} &middot; {details.email}<br />
                {details.address}<br />
                {details.city}{details.state ? `, ${details.state}` : ''}
                {details.postal ? ` ${details.postal}` : ''}<br />
                {details.country}
              </address>
            </section>

            {region === 'india' && (
              <label className="flex items-start gap-2.5 rounded-xl border bg-card p-4 text-sm">
                <input
                  type="checkbox"
                  checked={indiaWhatsAppConsent}
                  disabled={submitting}
                  onChange={(event) => setIndiaWhatsAppConsent(event.target.checked)}
                  className="mt-0.5"
                />
                <span>Send me paid order and delivery updates from YUVA on WhatsApp.</span>
              </label>
            )}
            {region === 'international' && (
              <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby="quote-next-step">
                <div>
                  <h2 id="quote-next-step" className="font-display text-lg font-semibold">What happens next</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Sunil will confirm the cargo charge and expected arrival. Save your private order link to check the quote before paying.
                  </p>
                </div>
                <label htmlFor="whatsapp-consent" className="flex items-start gap-2.5 text-sm">
                  <input
                    id="whatsapp-consent"
                    type="checkbox"
                    checked={whatsappConsent}
                    disabled={submitting}
                    onChange={(event) => setWhatsappConsent(event.target.checked)}
                    className="mt-0.5"
                  />
                  <span>I agree to receive my order quote and payment instructions on WhatsApp.</span>
                </label>
              </section>
            )}

          </div>
        )}
      </div>

      <aside aria-labelledby="checkout-summary" className="flex flex-col gap-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
        <div className="rounded-xl border bg-card p-4">
          <h2 id="checkout-summary" className="mb-3 font-display text-lg font-semibold">Order summary</h2>
          <ul className="mb-4 flex flex-col gap-1.5 text-sm text-muted-foreground">
            {availableLines.map((line) => (
              <li key={line.key} className="flex justify-between gap-3">
                <span>{line.qty} x {line.product.name} ({line.size.label})</span>
                <span>{inr(line.lineFinal)}</span>
              </li>
            ))}
          </ul>

          {region === 'india' && ((live && rate.data) || deliveryService === 'express') && (
            <fieldset className="mb-4 grid gap-2 rounded-lg border p-3" disabled={submitting}>
              <legend className="px-1 text-sm font-semibold">Delivery speed</legend>
              {(Object.keys(deliveryServices) as DeliveryService[]).map((service) => {
                const charge = charges[service]
                return (
                  <label key={service} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="delivery-service"
                        value={service}
                        checked={deliveryService === service}
                        disabled={service === 'express' && charge === null}
                        onChange={() => setDeliveryService(service)}
                      />
                      {deliveryServices[service]}
                    </span>
                    <span>{charge === null ? 'Unavailable' : inr(charge)}</span>
                  </label>
                )
              })}
            </fieldset>
          )}

          <div aria-live="polite">
            <OrderTotals
              totals={totals}
              delivery={delivery}
              pendingLabel={region === 'international' ? 'Cargo quote pending' : undefined}
              showTotal
            />
          </div>

          {checkingRate && (
            <p className="mt-3 text-xs text-muted-foreground" role="status">
              Checking the delivery charge for PIN {pin}...
            </p>
          )}

          {region === 'india' && !checkingRate && delivery === null && (
            <p className="mt-3 text-xs text-muted-foreground">
              {expressUnavailable
                ? 'Express is unavailable for this order. Choose Surface Shipping to continue.'
                : isPincode(pin)
                  ? 'A delivery quote is unavailable for this PIN. Payment requires a confirmed total.'
                  : 'Enter your six-digit PIN to check the delivery charge.'}
            </p>
          )}

        </div>

        <a
          href={whatsappUrl('Hi YUVA, I need help with my order.')}
          target="_blank"
          rel="noopener noreferrer"
          className="self-start rounded-sm text-sm text-muted-foreground underline underline-offset-4 focus-visible:outline-2"
        >
          Questions? Chat on WhatsApp
        </a>
      </aside>

      {step === 'review' && (
        <div className="flex flex-col gap-2 sm:flex-row lg:col-start-1 lg:row-start-2">
          <Button
            variant="outline"
            size="lg"
            className="h-12"
            onClick={() => {
              setStep('details')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            disabled={submitting}
          >
            Back
          </Button>
          <Button
            size="lg"
            className="h-12 flex-1 text-base"
            onClick={place}
            disabled={submitting || totals.count === 0 || checkingRate || expressUnavailable}
          >
            {(submitting || checkingRate) && <Loader2Icon className="animate-spin" />}
            {submitting
              ? 'Submitting…'
              : checkingRate
                ? 'Checking delivery charge…'
                : region === 'international'
                  ? 'Request shipping quote'
                  : delivery === null ? 'Submit order request' : 'Place order'}
          </Button>
        </div>
      )}
    </div>
  )
}
