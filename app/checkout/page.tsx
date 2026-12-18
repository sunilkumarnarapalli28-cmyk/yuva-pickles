import type { Metadata } from 'next'
import { CheckoutView } from '@/components/checkout-view'

export const metadata: Metadata = { title: 'Checkout' }

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <h1 className="mb-6 font-display text-3xl font-bold sm:text-4xl">Checkout</h1>
      <p className="-mt-3 mb-6 text-muted-foreground">Guest checkout. No account needed.</p>
      <CheckoutView />
    </div>
  )
}
