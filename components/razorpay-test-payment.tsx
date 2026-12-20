'use client'

import Script from 'next/script'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

interface PaymentResult {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

interface CheckoutOptions {
  key: string
  order_id: string
  amount: number
  currency: string
  name: string
  description: string
  prefill?: { contact: string }
  handler: (payment: PaymentResult) => void
  modal: { ondismiss: () => void }
}

interface CheckoutFailure {
  error?: Partial<Record<'code' | 'source' | 'step' | 'reason', string>>
}

interface RazorpayCheckout {
  open(): void
  on(event: 'payment.failed', handler: (result: CheckoutFailure) => void): void
}

type CheckoutWindow = Window & { Razorpay?: new (options: CheckoutOptions) => RazorpayCheckout }

async function paymentRequest(mode: 'test' | 'live', path: 'checkout' | 'confirm', payload: object) {
  const response = await fetch(`/api/orders/razorpay-${mode}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const result = await response.json().catch(() => null)
  if (!result || !response.ok) throw new Error(result?.error ?? 'The payment service is temporarily unavailable.')
  return result
}

export function RazorpayCheckoutPayment({ reference, trackingToken, mode, contact, onPaid }: {
  reference: string
  trackingToken: string
  mode: 'test' | 'live'
  contact?: string
  onPaid: () => void
}) {
  const [scriptReady, setScriptReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [payment, setPayment] = useState<PaymentResult | null>(null)
  const active = useRef(false)
  const access = { reference, trackingToken }

  async function confirm(result: PaymentResult) {
    try {
      setMessage('Checking payment with Razorpay…')
      for (const delay of [0, 1200, 2500, 4000]) {
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
        const response = await paymentRequest(mode, 'confirm', { ...access, ...result })
        if (response.review === true) {
          setMessage('Payment received and under review. Please keep your private order link for updates.')
          onPaid()
          return
        }
        if (response.paid === true) {
          setMessage(mode === 'test' ? 'Test payment confirmed.' : 'Payment confirmed.')
          onPaid()
          return
        }
      }
      setMessage('Razorpay is still processing your payment. Check its status again in a moment.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not confirm the payment. Try checking again.')
    } finally {
      active.current = false
      setBusy(false)
    }
  }

  async function pay() {
    const Razorpay = (window as CheckoutWindow).Razorpay
    if (active.current || !Razorpay) return
    active.current = true
    setBusy(true)
    setMessage('')
    try {
      const checkout = await paymentRequest(mode, 'checkout', access)
      let confirming = false
      let failureReported = false
      const razorpay = new Razorpay({
        key: checkout.keyId,
        order_id: checkout.orderId,
        amount: checkout.amount,
        currency: checkout.currency,
        name: 'YUVA Homemade Pickles',
        description: `${mode === 'test' ? 'Test order' : 'Order'} ${reference}`,
        ...(mode === 'live' && contact ? { prefill: { contact } } : {}),
        handler: (result) => {
          confirming = true
          setPayment(result)
          void confirm(result)
        },
        modal: { ondismiss: () => {
          if (confirming) return
          active.current = false
          setBusy(false)
          if (!failureReported) setMessage('Checkout closed before Razorpay returned a result.')
        } },
      })
      razorpay.on('payment.failed', ({ error }) => {
        failureReported = true
        if (mode === 'live') {
          setMessage('Razorpay could not complete the payment. Check your order status before trying again.')
          return
        }
        const details = [error?.code, error?.source, error?.step, error?.reason]
          .filter((value) => typeof value === 'string' && /^[a-z0-9_-]{1,80}$/i.test(value))
        setMessage(details.length ? `Razorpay test payment failed (${details.join(' · ')}).` : 'Razorpay reported a test payment failure without an error code.')
      })
      razorpay.open()
    } catch (error) {
      active.current = false
      setBusy(false)
      setMessage(error instanceof Error ? error.message : 'Could not open Razorpay Checkout.')
    }
  }

  function checkAgain() {
    if (!payment || active.current) return
    active.current = true
    setBusy(true)
    void confirm(payment)
  }

  return (
    <div className="grid justify-items-start gap-3">
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        onReady={() => setScriptReady(true)}
        onError={() => setMessage('Could not load Razorpay Checkout. Refresh this page to retry.')}
      />
      {mode === 'test' && <p className="text-sm text-muted-foreground">Razorpay Test Mode. The order uses a ₹60 test delivery charge and no real money moves.</p>}
      <Button onClick={payment ? checkAgain : () => void pay()} disabled={busy || !scriptReady}>
        {busy ? 'Please wait…' : payment ? 'Check payment status' : mode === 'test' ? 'Pay with Razorpay (test)' : 'Pay with Razorpay'}
      </Button>
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  )
}
