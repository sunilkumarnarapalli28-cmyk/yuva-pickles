import type { Metadata } from 'next'
import { Badge } from '@/components/ui/badge'
import { NotificationPreview } from '@/components/notification-preview'
import { integrations, isUpiReady } from '@/config/integrations'
import { indiaArrival, sampleOrder, toNotifyOrder } from '@/lib/notifications'

export const metadata: Metadata = {
  title: 'Draft review',
  robots: { index: false, follow: false },
}

export default function DraftReviewPage() {
  const rows = [
    {
      name: 'India order saving (Google Sheet)',
      status: integrations.indiaOrders.enabled ? 'Enabled in this build' : 'Off',
      detail: 'Guest orders are saved before payment. Check the Sheet with a test order.',
    },
    {
      name: 'UPI payment',
      status: isUpiReady() ? 'Configured in this build' : 'Off',
      detail: 'Available after the order total is confirmed. Sunil verifies payments manually.',
    },
    {
      name: 'International orders',
      status: 'Live test needed',
      detail: 'Verify the cargo quote and arrival date using a private order link.',
    },
    {
      name: 'Custom requests',
      status: 'WhatsApp handoff',
      detail: 'The customer reviews and sends their request in WhatsApp.',
    },
  ]

  const sample = toNotifyOrder(sampleOrder)
  const sampleDeliveryCharge = 69
  const arrivalPreview = indiaArrival(
    { ...sample, expectedArrival: '24 December 2026' },
    sampleDeliveryCharge,
    sample.subtotal + sampleDeliveryCharge,
  )

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <h1 className="mb-2 font-display text-3xl font-bold sm:text-4xl">
        Draft review
      </h1>
      <p className="mb-6 text-pretty text-muted-foreground">
        Check which order features are enabled in this build and which still
        need a live test.
      </p>

      <ul className="mb-10 divide-y rounded-xl border bg-card">
        {rows.map((row) => (
          <li
            key={row.name}
            className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-medium">{row.name}</p>
              <p className="text-sm text-muted-foreground">{row.detail}</p>
            </div>
            <Badge variant="secondary">{row.status}</Badge>
          </li>
        ))}
      </ul>

      <h2 className="mb-1 font-display text-2xl font-semibold">
        Arrival message preview
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        This is a sample arrival update. Viewing it sends no message.
      </p>
      <NotificationPreview template={arrivalPreview} />
    </div>
  )
}