'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { useCart } from '@/components/cart-provider'
import { ProductImage } from '@/components/product-image'
import { PriceDisplay } from '@/components/price-display'
import { QuantityStepper } from '@/components/quantity-stepper'
import { SizePicker } from '@/components/size-picker'
import { discountPercentFor, inr, priceOf } from '@/lib/pricing'
import type { Product } from '@/data/catalog'

interface Props {
  product: Product | null
  onClose: () => void
}

export function ProductDialog({ product, onClose }: Props) {
  return (
    <Dialog open={product !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-4xl">
        {product && <ProductOptions key={product.slug} product={product} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function ProductOptions({ product, onClose }: { product: Product; onClose: () => void }) {
  const router = useRouter()
  const { add, startBuyNow } = useCart()
  const firstAvailable = product.sizes.find((s) => s.available)
  const [sizeId, setSizeId] = useState(firstAvailable?.id ?? product.sizes[0].id)
  const [qty, setQty] = useState(1)

  const size = product.sizes.find((s) => s.id === sizeId) ?? product.sizes[0]
  const price = priceOf(product, size)
  const percent = discountPercentFor(product)
  const canBuy = size.available

  const addToCart = () => {
    add(product.slug, size.id, qty)
    toast.success(`${qty} x ${product.name} (${size.label}) added to cart`)
    onClose()
  }

  const buyNow = () => {
    startBuyNow(product.slug, size.id, qty)
    onClose()
    router.push('/checkout/')
  }

  return (
    <div className="grid md:grid-cols-2">
      <ProductImage product={product} sizes="(min-width: 768px) 450px, 100vw" className="aspect-4/3 md:aspect-auto md:h-full md:min-h-[26rem]" priority />
      <div className="flex flex-col gap-5 p-5 md:p-7">
        <div className="flex flex-col gap-2">
          {percent > 0 && <Badge className="w-fit bg-accent text-accent-foreground">{percent}% off every size</Badge>}
          <DialogTitle className="font-display text-2xl font-bold text-balance">{product.name}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-foreground/80">
            {product.description}
          </DialogDescription>
        </div>

        <div aria-live="polite">
          {canBuy ? (
            <PriceDisplay price={price} prefix={`${size.label}:`} className="text-lg" />
          ) : (
            <p className="font-semibold text-muted-foreground">This size is sold out</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">Pack size</p>
          <SizePicker product={product} value={sizeId} onChange={setSizeId} />
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">Quantity (number of packs)</p>
          <QuantityStepper value={qty} onChange={setQty} label={`${product.name} quantity`} />
        </div>

        {canBuy && (
          <p className="text-sm text-muted-foreground">
            Total for {qty} pack{qty > 1 ? 's' : ''}: <span className="font-semibold text-foreground">{inr(price.final * qty)}</span>
          </p>
        )}

        <div className="mt-auto flex flex-col gap-2 sm:flex-row">
          <Button size="lg" className="h-11 flex-1 text-sm" onClick={buyNow} disabled={!canBuy}>
            Buy Now
          </Button>
          <Button size="lg" variant="outline" className="h-11 flex-1 text-sm" onClick={addToCart} disabled={!canBuy}>
            Add to Cart
          </Button>
        </div>
      </div>
    </div>
  )
}
