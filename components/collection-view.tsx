'use client'

import { useMemo, useState } from 'react'
import { SlidersHorizontalIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { ProductCard } from '@/components/product-card'
import { ProductDialog } from '@/components/product-dialog'
import { inr, isAvailable, startingPrice } from '@/lib/pricing'
import { cn } from '@/lib/utils'
import type { Product } from '@/data/catalog'

type Availability = 'all' | 'in-stock' | 'sold-out'

const availabilityOptions: { value: Availability; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'in-stock', label: 'In stock' },
  { value: 'sold-out', label: 'Sold out' },
]

export function CollectionView({ products, showFilters }: { products: Product[]; showFilters: boolean }) {
  const [selected, setSelected] = useState<Product | null>(null)
  const [availability, setAvailability] = useState<Availability>('all')
  const [open, setOpen] = useState(false)

  const prices = useMemo(() => products.map((p) => startingPrice(p).final), [products])
  const lowest = Math.min(...prices)
  const highest = Math.max(...prices)
  const [maxPrice, setMaxPrice] = useState(highest)

  const visible = useMemo(
    () =>
      products.filter((p) => {
        if (availability === 'in-stock' && !isAvailable(p)) return false
        if (availability === 'sold-out' && isAvailable(p)) return false
        return startingPrice(p).final <= maxPrice
      }),
    [products, availability, maxPrice],
  )

  const filtersActive = availability !== 'all' || maxPrice < highest
  const reset = () => {
    setAvailability('all')
    setMaxPrice(highest)
  }

  return (
    <>
      {showFilters && (
        <section aria-label="Filters" className="mb-6 rounded-xl border bg-card p-4">
          <button
            type="button"
            className="flex w-full items-center gap-2 text-sm font-semibold md:hidden"
            aria-expanded={open}
            aria-controls="filter-panel"
            onClick={() => setOpen((o) => !o)}
          >
            <SlidersHorizontalIcon className="size-4" />
            Filters{filtersActive ? ' (active)' : ''}
          </button>
          <div
            id="filter-panel"
            className={cn('mt-4 grid gap-5 md:mt-0 md:grid md:grid-cols-[auto_1fr_auto] md:items-end', !open && 'hidden md:grid')}
          >
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold" id="availability-label">Availability</p>
              <div role="radiogroup" aria-labelledby="availability-label" className="flex gap-2">
                {availabilityOptions.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={availability === o.value}
                    onClick={() => setAvailability(o.value)}
                    className={cn(
                      'min-h-10 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                      availability === o.value ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted',
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 md:max-w-sm">
              <p className="text-sm font-semibold">
                Starting price up to <span className="text-accent">{inr(maxPrice)}</span>
              </p>
              <Slider
                min={lowest}
                max={highest}
                step={10}
                value={[maxPrice]}
                onValueChange={(v) => setMaxPrice(Array.isArray(v) ? v[0] : v)}
                aria-label="Maximum starting price"
              />
            </div>

            <Button variant="outline" className="h-10" onClick={reset} disabled={!filtersActive}>
              Clear filters
            </Button>
          </div>
        </section>
      )}

      <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
        Showing {visible.length} of {products.length}
      </p>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-display text-lg font-semibold">Nothing matches those filters</p>
          <Button className="mt-4" variant="outline" onClick={reset}>
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((p, i) => (
            <li key={p.slug} className="flex">
              <div className="flex w-full flex-col">
                <ProductCard product={p} onChoose={setSelected} priority={i < 4} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <ProductDialog product={selected} onClose={() => setSelected(null)} />
    </>
  )
}
