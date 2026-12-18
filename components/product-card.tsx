'use client'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ProductImage } from '@/components/product-image'
import { PriceDisplay } from '@/components/price-display'
import { discountPercentFor, isAvailable, startingPrice } from '@/lib/pricing'
import type { Product } from '@/data/catalog'

interface Props {
  product: Product
  onChoose: (product: Product) => void
  priority?: boolean
}

export function ProductCard({ product, onChoose, priority }: Props) {
  const available = isAvailable(product)
  const price = startingPrice(product)
  const percent = discountPercentFor(product)

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="relative">
        <ProductImage
          product={product}
          priority={priority}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
        />
        {percent > 0 && available && (
          <Badge className="absolute top-2 left-2 bg-accent text-accent-foreground">{percent}% off</Badge>
        )}
        {!available && <Badge className="absolute top-2 left-2" variant="secondary">Sold out</Badge>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
        <h3 className="font-display text-base font-semibold leading-snug text-balance sm:text-lg">{product.name}</h3>
        <PriceDisplay price={price} prefix="From" className="mt-auto" />
        <Button size="lg" className="h-11 w-full text-sm" onClick={() => onChoose(product)}>
          Choose Options
        </Button>
      </div>
    </article>
  )
}
