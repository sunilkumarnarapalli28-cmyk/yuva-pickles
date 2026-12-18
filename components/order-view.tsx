'use client'

import Image from 'next/image'
import Link from 'next/link'
import { CheckCircle2Icon, InfoIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCart } from '@/components/cart-provider'
import { useCheckout } from '@/components/checkout-provider'
import { NotificationPreview } from '@/components/notification-preview'
import { integrations, isPaymentFormReady, isUpiReady } from '@/config/integrations'
import { whatsappUrl } from '@/config/site'
import { inr } from '@/lib/pricing'
import { orderReceived, toNotifyOrder } from '@/lib/notifications'
import { paymentReportedUrl } from '@/lib/submit'

export function OrderView() {
  const { ready, lastOrder, setLastOrder } = useCheckout()
  const { finishCheckout } = useCart()

  if (!ready) return <p className="py-10 text-muted-foreground">Loading...</p>

  if (!lastOrder) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed p-12 text-center">
        <h2 className="font-display text-xl font-semibold">No recent order</h2>
        <p className="text-muted-foreground">Orders you submit in this browser session appear here.</p>
        <Button size="lg" className="h-11" render={<Link href="/" />}>Back to shop</Button>
      </div>
    )
  }

  const { order, submit, handoffUrl } = lastOrder
  const draft = submit.mode === 'draft'
  const intl = order.region === 'international'
  const payable = !intl && order.total !== null
  const upi = integrations.upi
  const upiLink =
    payable && isUpiReady()
      ? `upi://pay?pa=${encodeURIComponent(upi.upiId)}&pn=${encodeURIComponent(upi.payeeName)}&am=${order.total}&cu=INR&tn=${encodeURIComponent(order.reference)}`
      : null
  const paidUrl = payable && order.total !== null ? paymentReportedUrl(order.reference, order.total) : null

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-5">
        <CheckCircle2Icon className="size-8 text-primary" aria-hidden="true" />
        <h1 className="font-display text-3xl font-bold text-balance">
          {draft ? 'Order request recorded (draft)' : 'Thank you, your order request is in'}
        </h1>
        <p className="text-sm text-muted-foreground">
          Reference: <span className="font-mono font-semibold text-foreground">{order.reference}</span> &middot; Status:{' '}
          <span className="font-semibold text-foreground">{order.status}</span>
        </p>
        {draft && (
          <p className="flex gap-2 rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm">
            <InfoIcon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            <span>
              This is a draft preview. {submit.message} Your cart has been kept so you can keep reviewing.
            </span>
          </p>
        )}
      </div>

      <section aria-labelledby="order-items" className="rounded-xl border bg-card p-5">
        <h2 id="order-items" className="mb-3 font-display text-xl font-semibold">Your items</h2>
        <ul className="flex flex-col divide-y text-sm">
          {order.lines.map((l, i) => (
            <li key={i} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex justify-between gap-3">
                <span className="font-medium">{l.qty} x {l.name} ({l.size})</span>
                <span className="font-semibold">{inr(l.lineTotal)}</span>
              </div>
              {l.note && <p className="text-muted-foreground">Note: {l.note}</p>}
            </li>
          ))}
        </ul>
        <dl className="mt-4 flex flex-col gap-2 border-t pt-4 text-sm">
          {order.discountTotal > 0 && (
            <div className="flex justify-between"><dt className="text-muted-foreground">Discount applied</dt><dd className="text-accent">-{inr(order.discountTotal)}</dd></div>
          )}
          <div className="flex justify-between"><dt>Item subtotal</dt><dd className="font-semibold">{inr(order.subtotal)}</dd></div>
          <div className="flex justify-between">
            <dt>Delivery</dt>
            <dd className="font-semibold">{order.deliveryCharge === null ? (intl ? 'To be confirmed' : 'Pending') : inr(order.deliveryCharge)}</dd>
          </div>
          {order.total !== null && (
            <div className="flex justify-between border-t pt-3 text-base">
              <dt className="font-semibold">Total</dt>
              <dd className="font-display text-xl font-bold text-accent">{inr(order.total)}</dd>
            </div>
          )}
        </dl>
      </section>

      <section aria-labelledby="payment" className="rounded-xl border bg-card p-5">
        <h2 id="payment" className="mb-3 font-display text-xl font-semibold">Payment</h2>
        {intl && (
          <div className="flex flex-col items-start gap-3 text-sm leading-relaxed">
            <p>
              {handoffUrl
                ? 'One more step: open the order form so Sunil receives your request. We then confirm the cargo charge and send your full total and a secure payment link on WhatsApp. Nothing is charged now.'
                : 'We\u2019ll confirm the cargo charge and send your full total and a secure payment link on WhatsApp. Nothing is charged now.'}
            </p>
            {handoffUrl && (
              <Button size="lg" className="h-11" render={<a href={handoffUrl} target="_blank" rel="noopener noreferrer" />}>
                Continue to the order form
              </Button>
            )}
          </div>
        )}
        {!intl && !payable && (
          <p className="text-sm leading-relaxed">
            Sunil will confirm your delivery charge and final total on WhatsApp. Payment opens once the total is confirmed,
            so there is nothing to pay yet.
          </p>
        )}
        {payable && !isUpiReady() && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            UPI payment is not switched on in this draft. Once Sunil adds his UPI ID and QR code, your confirmed total of{' '}
            <strong className="text-foreground">{inr(order.total ?? 0)}</strong> can be paid here.
          </p>
        )}
        {payable && isUpiReady() && (
          <div className="flex flex-col items-start gap-4 sm:flex-row">
            <Image src={upi.qrImagePath} alt={`UPI QR code for ${upi.payeeName}`} width={180} height={180} className="rounded-lg border" />
            <div className="flex flex-col gap-3 text-sm">
              <p>Pay <strong>{inr(order.total ?? 0)}</strong> to <strong>{upi.upiId}</strong> and add <span className="font-mono">{order.reference}</span> as the note.</p>
              {upiLink && <Button className="h-11" render={<a href={upiLink} />}>Pay with UPI app</Button>}
              {paidUrl && isPaymentFormReady() ? (
                <Button variant="outline" className="h-11" render={<a href={paidUrl} target="_blank" rel="noopener noreferrer" />}>I&apos;ve paid</Button>
              ) : (
                <p className="text-muted-foreground">After paying, message the screenshot to Sunil on WhatsApp.</p>
              )}
            </div>
          </div>
        )}
      </section>

      {draft && (
        <section aria-labelledby="msgs" className="flex flex-col gap-3">
          <h2 id="msgs" className="font-display text-xl font-semibold">Customer message preview</h2>
          <NotificationPreview template={orderReceived(toNotifyOrder(order))} />
        </section>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="h-11" render={<a href={whatsappUrl(`Hi YUVA, about my order ${order.reference}`)} target="_blank" rel="noopener noreferrer" />}>
          Message Sunil on WhatsApp
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="h-11"
          render={<Link href="/" />}
          onClick={() => {
            if (draft) finishCheckout(Boolean(lastOrder.buyNow))
            setLastOrder(null)
          }}
        >
          Start a new order
        </Button>
      </div>
    </div>
  )
}
