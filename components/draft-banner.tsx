import Link from 'next/link'
import { integrations } from '@/config/integrations'
import { siteConfig } from '@/config/site'

export function DraftBanner() {
  if (!siteConfig.draftMode || integrations.indiaOrders.enabled) {
    return null
  }

  return (
    <div className="bg-secondary px-4 py-2 text-center text-sm text-secondary-foreground">
      <span className="font-semibold">India checkout preview.</span>{' '}
      You can browse and review prices before ordering opens.{' '}
      <Link href="/draft-review/" className="font-medium underline underline-offset-2">
        See what is connected
      </Link>
    </div>
  )
}