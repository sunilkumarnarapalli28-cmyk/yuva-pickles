import Image from 'next/image'
import { ImageIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Product } from '@/data/catalog'

interface Props {
  product: Product
  sizes: string
  className?: string
  priority?: boolean
}

/** Real photo when supplied, otherwise a clearly labelled placeholder. */
export function ProductImage({ product, sizes, className, priority }: Props) {
  if (product.image) {
    return (
      <div className={cn('relative aspect-4/3 overflow-hidden bg-muted', className)}>
        <Image
          src={product.image}
          alt={`${product.name}, homemade by YUVA`}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      </div>
    )
  }
  return (
    <div
      className={cn(
        'flex aspect-4/3 flex-col items-center justify-center gap-2 bg-muted p-4 text-center text-muted-foreground',
        className,
      )}
      role="img"
      aria-label={`${product.name}: photo coming soon`}
    >
      <ImageIcon className="size-8" aria-hidden="true" />
      <span className="text-sm font-medium">Photo coming soon</span>
    </div>
  )
}
