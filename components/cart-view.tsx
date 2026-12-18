'use client'

import Link from 'next/link'
import { MessageCircleIcon, ShoppingBagIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useCart } from '@/components/cart-provider'
import { ProductImage } from '@/components/product-image'
import { QuantityStepper } from '@/components/quantity-stepper'
import { SizePicker } from '@/components/size-picker'
import { OrderTotals } from '@/components/order-totals'
import { whatsappUrl } from '@/config/site'
import { inr } from '@/lib/pricing'

export function CartView() {
  const { ready, lines, totals, setQty, setNote, setSize, remove } = useCart()

  if (!ready) return <p className="py-10 text-muted-foreground">Loading your cart...</p>

  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed p-12 text-center">
        <ShoppingBagIcon className="size-10 text-muted-foreground" aria-hidden="true" />
        <h2 className="font-display text-xl font-semibold">Your cart is empty</h2>
        <p className="text-muted-foreground">Pick a pickle you like and it will show up here.</p>
        <Button size="lg" className="h-11" render={<Link href="/non-veg-pickles/" />}>
          Browse Pickles
        </Button>
      </div>
    )
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <ul className="flex flex-col gap-4">
        {lines.map((l) => (
          <li key={l.key} className="rounded-xl border bg-card p-3 sm:p-4">
            <div className="flex gap-3 sm:gap-4">
              <div className="w-24 shrink-0 overflow-hidden rounded-lg sm:w-32">
                <ProductImage product={l.product} sizes="128px" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-base font-semibold leading-snug sm:text-lg">{l.product.name}</h2>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(l.key)}
                    aria-label={`Remove ${l.product.name} ${l.size.label}`}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
                {l.unavailable && (
                  <p className="text-sm font-medium text-destructive">
                    This size is sold out. Choose another size or remove it.
                  </p>
                )}
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-semibold">{inr(l.unitFinal)}</span>
                  {l.percentOff > 0 && (
                    <>
                      <s className="text-muted-foreground">{inr(l.unitOriginal)}</s>
                      <span className="text-accent">{l.percentOff}% off</span>
                    </>
                  )}
                  <span className="text-muted-foreground">per pack</span>
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Pack size</p>
                <SizePicker
                  product={l.product}
                  value={l.size.id}
                  onChange={(id) => setSize(l.key, id)}
                  compact
                  name={`Pack size for ${l.product.name}`}
                />
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Quantity (packs)</p>
                <div className="flex items-center gap-4">
                  <QuantityStepper
                    value={l.qty}
                    onChange={(q) => setQty(l.key, q)}
                    label={`${l.product.name} ${l.size.label} quantity`}
                  />
                  <p className="ml-auto font-display text-lg font-bold">{inr(l.lineFinal)}</p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-1.5">
              <Label htmlFor={`note-${l.key}`}>Special instructions (optional)</Label>
              <Textarea
                id={`note-${l.key}`}
                value={l.note}
                maxLength={300}
                rows={2}
                placeholder="For example: less spicy, extra oil, gift packing"
                onChange={(e) => setNote(l.key, e.target.value)}
              />
            </div>
          </li>
        ))}
      </ul>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 font-display text-lg font-semibold">Order summary</h2>
          <OrderTotals totals={totals} deliveryNote="Delivery is added at checkout" />
          <Button size="lg" className="mt-4 h-12 w-full text-base" render={<Link href="/checkout/" />}>
            Go to checkout
          </Button>
          <Button variant="ghost" className="mt-2 h-10 w-full" render={<Link href="/non-veg-pickles/" />}>
            Continue shopping
          </Button>
        </div>
        <div className="rounded-xl border bg-secondary/40 p-4 text-sm">
          <p className="font-semibold">Need something different?</p>
          <p className="mt-1 text-muted-foreground">Talk to Sunil about a custom pack, bulk order or gift.</p>
          <Button
            variant="outline"
            className="mt-3 h-10 w-full"
            render={<a href={whatsappUrl('Hi YUVA, I would like to discuss a custom request.')} target="_blank" rel="noopener noreferrer" />}
          >
            <MessageCircleIcon /> Chat on WhatsApp
          </Button>
          <Button variant="link" className="mt-1 h-9 w-full" render={<Link href="/custom-request/" />}>
            Or send a custom request form
          </Button>
        </div>
      </aside>
    </div>
  )
}
