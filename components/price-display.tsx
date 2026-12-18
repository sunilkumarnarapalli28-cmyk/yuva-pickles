import { inr, type Price } from '@/lib/pricing'
import { cn } from '@/lib/utils'

export function PriceDisplay({
  price,
  prefix,
  className,
}: {
  price: Price
  prefix?: string
  className?: string
}) {
  const discounted = price.percentOff > 0
  return (
    <p className={cn('flex flex-wrap items-baseline gap-x-2', className)}>
      {prefix && <span className="text-sm text-muted-foreground">{prefix}</span>}
      <span className="font-display text-xl font-bold text-accent">{inr(price.final)}</span>
      {discounted && (
        <>
          <span className="sr-only">, was {inr(price.original)}</span>
          <s className="text-sm text-muted-foreground" aria-hidden="true">
            {inr(price.original)}
          </s>
        </>
      )}
    </p>
  )
}
