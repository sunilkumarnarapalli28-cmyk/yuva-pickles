'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { whatsappUrl } from '@/config/site'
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
  const response = await fetch('/api/international/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reference, trackingToken }),
  })
  if (response.status === 404) throw new Error('This order link is invalid.')

  const result = (await response.json().catch(() => null)) as {
    ok?: boolean
    tracking?: InternationalStatus
  } | null
  if (!response.ok || !result?.ok || !result.tracking) {
    throw new Error('The order status is temporarily unavailable.')
  }
  return result.tracking
}

export default function InternationalOrderStatusPage() {
  const [key, setKey] = useState<StatusKey | null | undefined>(undefined)
  const [copyFeedback, setCopyFeedback] = useState('')

  useEffect(() => {
    const readLink = () => {
      setCopyFeedback('')
      const params = new URLSearchParams(window.location.hash.slice(1))
      const ref = params.get('ref') ?? ''
      const token = params.get('token') ?? ''
      setKey(
        /^YUVA-INTL-\d{6}-[A-Z0-9]{4,8}$/.test(ref) && /^[a-f0-9]{64}$/.test(token)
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

  const quoteReady = Boolean(
    order && order.cargoCharge !== null && order.total !== null && order.expectedArrival,
  )
  const status = order?.status === 'Request received'
    ? quoteReady ? 'Your quote is ready' : 'Request received. Waiting for your cargo quote.'
    : order?.status
  const currency = (amount: number | null) => amount === null ? 'Pending' : inr(amount)

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Your international order</h1>
        <p className="text-sm text-muted-foreground">{key[0]}</p>
        <p className="text-sm text-muted-foreground">Save this private link to check your quote later.</p>
      </div>

      {error && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
      {!order && !error && <p role="status">Checking order status…</p>}

      {order && (
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <p className="font-semibold" aria-live="polite">{status}</p>
          <p className="whitespace-pre-line break-words text-sm">{order.items}</p>
          <dl className="grid grid-cols-[1fr_auto] gap-2 text-sm">
            <dt>Item subtotal</dt><dd>{inr(order.subtotal)}</dd>
            <dt>Cargo delivery</dt><dd>{currency(order.cargoCharge)}</dd>
            <dt className="font-semibold">Total</dt>
            <dd className="font-semibold">{currency(order.total)}</dd>
            <dt>Expected arrival</dt><dd>{order.expectedArrival || 'Pending'}</dd>
          </dl>

          {['Request received', 'Quote sent'].includes(order.status) && (
            quoteReady ? (
              <Button render={<a href={whatsappUrl(`Hi YUVA, could you send payment instructions for ${order.reference}?`)} target="_blank" rel="noopener noreferrer" />}>
                Ask for payment instructions on WhatsApp
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">Check this page for the cargo charge and expected arrival before paying.</p>
            )
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void mutate()} disabled={isValidating}>
          Refresh status
        </Button>
        {order && (
          <Button
            variant="outline"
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
        <Button variant="link" render={<Link href="/" />}>Continue shopping</Button>
      </div>
      <p className="text-sm text-muted-foreground" role="status">{copyFeedback}</p>
    </main>
  )
}
