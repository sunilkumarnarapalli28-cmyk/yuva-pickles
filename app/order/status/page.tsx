'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { useCheckout } from '@/components/checkout-provider'
import { RazorpayCheckoutPayment } from '@/components/razorpay-test-payment'
import { UpiOrderPayment } from '@/components/upi-order-payment'
import { whatsappUrl } from '@/config/site'
import { INDIA_REFERENCE_PATTERN, ORDER_TRACKING_TOKEN_PATTERN, REFERENCE_PATTERN, privateOrderPath, type IndiaOrderStatus } from '@/lib/orders'
import { indianMobile } from '@/lib/phone'
import { inr } from '@/lib/pricing'

type StatusKey = readonly [reference: string, trackingToken: string]

interface InternationalStatus {
  reference: string
  items: string
  subtotal: number
  cargoCharge: number | null
  total: number | null
  expectedArrival: string
  status: string
}

async function loadStatus([reference, trackingToken]: StatusKey) {
  const india = INDIA_REFERENCE_PATTERN.test(reference)
  const response = await fetch(india ? '/api/orders/status' : '/api/international/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reference, trackingToken }),
  })
  if (response.status === 404) throw new Error('This order link is invalid.')

  const result = (await response.json().catch(() => null)) as {
    ok?: boolean
    tracking?: IndiaOrderStatus | InternationalStatus
    razorpayTest?: boolean
    razorpayLive?: 'available' | 'paused'
  } | null
  if (!response.ok || !result?.ok || !result.tracking) {
    throw new Error('The order status is temporarily unavailable.')
  }
  if (india && 'paymentStatus' in result.tracking) {
    return {
      ...result.tracking,
      region: 'india' as const,
      razorpayTest: result.razorpayTest === true,
      razorpayAvailability: result.razorpayLive,
    }
  }
  if (!india && 'cargoCharge' in result.tracking) return { ...result.tracking, region: 'international' as const }
  throw new Error('The order status is temporarily unavailable.')
}

export default function OrderStatusPage() {
  const { lastOrder } = useCheckout()
  const [key, setKey] = useState<StatusKey | null | undefined>(undefined)
  const [copyFeedback, setCopyFeedback] = useState('')

  useEffect(() => {
    const readLink = () => {
      setCopyFeedback('')
      const params = new URLSearchParams(window.location.hash.slice(1))
      const ref = params.get('ref') ?? ''
      const token = params.get('token') ?? ''
      setKey(
        REFERENCE_PATTERN.test(ref) && ORDER_TRACKING_TOKEN_PATTERN.test(token)
          ? [ref, token]
          : null,
      )
    }
    readLink()
    window.addEventListener('hashchange', readLink)
    return () => window.removeEventListener('hashchange', readLink)
  }, [])

  const { data: order, error, isValidating, mutate } = useSWR(key ?? null, loadStatus, {
    refreshInterval: 30_000,
    shouldRetryOnError: false,
  })

  if (key === undefined) return <p className="p-8" role="status">Opening your order…</p>
  if (!key) return <p className="p-8">Open the private link from your order confirmation.</p>

  const india = INDIA_REFERENCE_PATTERN.test(key[0])
  const mobile = india && lastOrder?.trackingUrl === privateOrderPath(...key)
    ? indianMobile(lastOrder.order.customer.phone)
    : null
  const quoteReady = Boolean(order?.region === 'international' && order.cargoCharge !== null && order.total !== null && order.expectedArrival)
  const status = order?.region === 'international' && order.status === 'Request received'
    ? (quoteReady ? 'Your quote is ready' : 'Request received. Waiting for your cargo quote.')
    : order?.status
  const currency = (amount: number | null) => amount === null ? 'Pending' : inr(amount)

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{india ? 'Your India order' : 'Your international order'}</h1>
        <p className="text-sm text-muted-foreground">{key[0]}</p>
        <p className="text-sm text-muted-foreground">
          {india ? 'Save this private link to check your payment and delivery updates.' : 'Save this private link to check your quote later.'}
        </p>
      </div>

      {error && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
      {!order && !error && <p role="status">Checking order status…</p>}

      {order && !error && (
        <Button
          variant="outline"
          className="w-fit"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(window.location.href)
              setCopyFeedback('Private order link copied.')
            } catch {
              setCopyFeedback('Copy the link from your browser’s address bar.')
            }
          }}
        >
          Copy private order link
        </Button>
      )}
      {copyFeedback && <p className="text-sm text-muted-foreground" role="status">{copyFeedback}</p>}

      {order && !error && (
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <p className="font-semibold" aria-live="polite">{status}</p>
          <p className="whitespace-pre-line break-words text-sm">{order.items}</p>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-sm [&_dd]:text-right" aria-live="polite">
            <dt>Item subtotal</dt><dd>{inr(order.subtotal)}</dd>
            <dt>{order.region === 'india' ? 'Delivery charge' : 'Cargo delivery'}</dt>
            <dd>{currency(order.region === 'india' ? order.deliveryCharge : order.cargoCharge)}</dd>
            <dt className="font-semibold">Total</dt>
            <dd className="font-semibold">{currency(order.total)}</dd>
            {order.region === 'india' && <><dt>Payment status</dt><dd className="font-medium">{order.paymentStatus}</dd></>}
            <dt>Expected arrival</dt><dd>{order.expectedArrival || 'Pending'}</dd>
          </dl>

          {order.region === 'international' && ['Request received', 'Quote sent'].includes(order.status) && (
            quoteReady ? (
              <Button render={<a href={whatsappUrl(`Hi YUVA, could you send payment instructions for ${order.reference}?`)} target="_blank" rel="noopener noreferrer" />}>
                Ask for payment instructions on WhatsApp
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">Check this page for the cargo charge and expected arrival before paying.</p>
            )
          )}
          {order.region === 'india' && order.paymentStatus === 'Awaiting total' && (
            <p className="text-sm text-muted-foreground">Please wait until Sunil confirms the delivery charge before paying.</p>
          )}
          {order.region === 'india' && order.paymentStatus === 'Paid' && (
            <p className="text-sm text-muted-foreground">{order.razorpayTest ? 'Razorpay confirmed your test payment.' : 'Your payment has been confirmed.'}</p>
          )}
          {order.region === 'india' && order.paymentStatus === 'Payment needs review' && (
            <p className="text-sm text-muted-foreground">Your payment needs review. Keep this private link and contact Sunil before making another payment.</p>
          )}
        </section>
      )}

      {order?.region === 'india' && !error && order.paymentStatus === 'Awaiting payment' && order.total !== null &&
        ['awaiting payment', 'order requested', 'delivery charge pending', ''].includes(order.status.trim().toLowerCase()) && (
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5" aria-labelledby="payment-heading">
          <h2 id="payment-heading" className="font-display text-xl font-semibold">
            {order.razorpayTest ? 'Test payment' : order.razorpayAvailability ? 'Payment' : 'Pay by UPI'}
          </h2>
          {order.razorpayTest || order.razorpayAvailability === 'available' ? (
            <RazorpayCheckoutPayment
              key={key[1]} reference={order.reference} trackingToken={key[1]}
              contact={mobile ? `+91${mobile}` : undefined}
              mode={order.razorpayTest ? 'test' : 'live'} onPaid={() => void mutate()}
            />
          ) : order.razorpayAvailability === 'paused' ? (
            <p className="text-sm text-muted-foreground">Online payment is temporarily unavailable for this order. Check back or contact Sunil.</p>
          ) : <UpiOrderPayment reference={order.reference} total={order.total} />}
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void mutate()} disabled={isValidating}>
          Refresh status
        </Button>
        <Button variant="link" render={<Link href="/" />}>Continue shopping</Button>
      </div>
    </div>
  )
}
