'use client'

import { cn } from '@/lib/utils'
import { inr, priceOf } from '@/lib/pricing'
import type { Product } from '@/data/catalog'

interface Props {
  product: Product
  value: string
  onChange: (sizeId: string) => void
  /** Compact variant used inside the cart. */
  compact?: boolean
  name?: string
}

export function SizePicker({ product, value, onChange, compact, name = 'Pack size' }: Props) {
  return (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-2">
      {product.sizes.map((size) => {
        const selected = size.id === value
        const price = priceOf(product, size)
        return (
          <button
            key={size.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={!size.available}
            onClick={() => onChange(size.id)}
            className={cn(
              'flex min-h-11 flex-col items-start rounded-lg border px-3 py-1.5 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
              selected ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'bg-background hover:bg-muted',
              compact && 'min-h-9 py-1',
            )}
          >
            <span className="text-sm font-semibold">{size.label}</span>
            {!compact && (
              <span className="text-xs text-muted-foreground">
                {size.available ? inr(price.final) : 'Sold out'}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
