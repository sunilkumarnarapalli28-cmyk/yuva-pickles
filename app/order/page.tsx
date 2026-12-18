import type { Metadata } from 'next'
import { OrderView } from '@/components/order-view'

export const metadata: Metadata = { title: 'Order received' }

export default function OrderPage() {
  return (
    <div className="px-4 py-8 sm:py-10">
      <OrderView />
    </div>
  )
}
