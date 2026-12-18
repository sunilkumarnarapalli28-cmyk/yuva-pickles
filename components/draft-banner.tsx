import Link from 'next/link'
import { siteConfig } from '@/config/site'

export function DraftBanner() {
  if (!siteConfig.draftMode) return null
  return (
    <div className="bg-secondary px-4 py-2 text-center text-sm text-secondary-foreground">
      <span className="font-semibold">Draft for review.</span> Orders, payments and messages are switched off, so nothing
      you submit is sent.{' '}
      <Link href="/draft-review/" className="font-medium underline underline-offset-2">
        See what is connected
      </Link>
    </div>
  )
}
