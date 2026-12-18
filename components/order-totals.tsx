import { inr, type Totals } from '@/lib/pricing'

interface Props {
  totals: Totals
  /** undefined = not shown, null = pending, number = confirmed */
  delivery?: number | null
  deliveryNote?: string
  /** Label for the grand total when it is known. */
  showTotal?: boolean
  pendingLabel?: string
}

export function OrderTotals({ totals, delivery, deliveryNote, showTotal, pendingLabel = 'Delivery charge pending' }: Props) {
  return (
    <dl className="flex flex-col gap-2 text-sm">
      {totals.savings > 0 && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Original price</dt>
          <dd><s className="text-muted-foreground">{inr(totals.originalSubtotal)}</s></dd>
        </div>
      )}
      {totals.savings > 0 && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Non-veg pickle discount (10%)</dt>
          <dd className="font-medium text-accent">-{inr(totals.savings)}</dd>
        </div>
      )}
      <div className="flex justify-between gap-4">
        <dt className="font-medium">Item subtotal</dt>
        <dd className="font-semibold">{inr(totals.subtotal)}</dd>
      </div>
      {delivery !== undefined && (
        <div className="flex justify-between gap-4">
          <dt className="font-medium">Delivery</dt>
          <dd className={delivery === null ? 'text-right font-medium text-muted-foreground' : 'font-semibold'}>
            {delivery === null ? pendingLabel : inr(delivery)}
          </dd>
        </div>
      )}
      {delivery === undefined && deliveryNote && (
        <p className="text-xs text-muted-foreground">{deliveryNote}</p>
      )}
      {showTotal && delivery !== undefined && delivery !== null && (
        <div className="flex justify-between gap-4 border-t pt-3 text-base">
          <dt className="font-semibold">Total</dt>
          <dd className="font-display text-xl font-bold text-accent">{inr(totals.subtotal + delivery)}</dd>
        </div>
      )}
    </dl>
  )
}
