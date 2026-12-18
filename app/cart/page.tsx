import type { Metadata } from 'next'
import { CartView } from '@/components/cart-view'

export const metadata: Metadata = { title: 'Your cart' }

export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <h1 className="mb-6 font-display text-3xl font-bold sm:text-4xl">Your cart</h1>
      <CartView />
    </div>
  )
}
