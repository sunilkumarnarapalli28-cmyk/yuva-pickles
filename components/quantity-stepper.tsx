'use client'

import { MinusIcon, PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { siteConfig } from '@/config/site'

interface Props {
  value: number
  onChange: (value: number) => void
  label: string
}

export function QuantityStepper({ value, onChange, label }: Props) {
  const max = siteConfig.limits.maxQuantityPerLine
  return (
    <div className="inline-flex items-center rounded-lg border bg-background" role="group" aria-label={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        className="size-11 rounded-r-none"
        onClick={() => onChange(Math.max(1, value - 1))}
        disabled={value <= 1}
        aria-label={`Decrease ${label}`}
      >
        <MinusIcon />
      </Button>
      <span className="min-w-10 text-center text-base font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        className="size-11 rounded-l-none"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`Increase ${label}`}
      >
        <PlusIcon />
      </Button>
    </div>
  )
}
