import type { Metadata } from 'next'
import { Badge } from '@/components/ui/badge'
import { NotificationPreview } from '@/components/notification-preview'
import {
  integrations,
  isGoogleFormReady,
  isInternationalFormReady,
  isPaymentFormReady,
  isUpiReady,
} from '@/config/integrations'
import { siteConfig } from '@/config/site'
import { expectedArrival, internationalQuote, orderReceived, sampleOrder, toNotifyOrder } from '@/lib/notifications'

export const metadata: Metadata = {
  title: 'Draft review',
  robots: { index: false, follow: false },
}

export default function DraftReviewPage() {
  const rows: { name: string; on: boolean; detail: string }[] = [
    { name: 'India order saving (Google Sheet)', on: integrations.indiaOrders.enabled, detail: 'Orders POST to /api/orders, which writes to the "India Orders" tab.' },
    { name: 'International order form', on: isInternationalFormReady(), detail: 'Needs the Google Form URL and entry IDs.' },
    { name: 'Custom request form', on: integrations.customRequestForm.formResponseUrl !== '' && isGoogleFormReady(integrations.customRequestForm), detail: 'Needs the Google Form URL and entry IDs.' },
    { name: 'UPI payment', on: isUpiReady(), detail: 'Needs Sunil\u2019s UPI ID and QR image.' },
    { name: '"I\u2019ve paid" form', on: isPaymentFormReady(), detail: 'Needs the payment-reported Google Form.' },
    { name: 'WhatsApp and SMS messages', on: integrations.notifications.enabled, detail: 'Needs a provider connected on the server.' },
    { name: 'Customer accounts', on: integrations.accounts.enabled, detail: 'Waiting on what accounts should do.' },
  ]
  const sample = toNotifyOrder(sampleOrder)
  const intl = { ...sample, region: 'international' as const, reference: 'YUVA-INTL-261218-SAMPLE' }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <h1 className="mb-2 font-display text-3xl font-bold sm:text-4xl">Draft review</h1>
      <p className="mb-6 text-muted-foreground text-pretty">
        Draft mode is {siteConfig.draftMode ? 'on' : 'off'}. Everything below is switched off until Sunil connects it, so nothing a visitor submits leaves their browser.
      </p>

      <ul className="mb-10 divide-y rounded-xl border bg-card">
        {rows.map((r) => (
          <li key={r.name} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">{r.name}</p>
              <p className="text-sm text-muted-foreground">{r.detail}</p>
            </div>
            <Badge variant={r.on ? 'default' : 'secondary'}>{r.on ? 'Connected' : 'Off in draft'}</Badge>
          </li>
        ))}
      </ul>

      <h2 className="mb-1 font-display text-2xl font-semibold">Message previews</h2>
      <p className="mb-4 text-sm text-muted-foreground">Sample wording customers would receive. Review and edit in lib/notifications.ts.</p>
      <div className="flex flex-col gap-4">
        <NotificationPreview template={orderReceived(sample)} />
        <NotificationPreview template={internationalQuote(intl, 1800, 'https://pay.example.com/sample')} />
        <NotificationPreview template={expectedArrival(sample, '24 December 2026')} />
      </div>
    </div>
  )
}
