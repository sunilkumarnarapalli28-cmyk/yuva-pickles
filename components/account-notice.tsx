import Link from 'next/link'
import { Button } from '@/components/ui/button'

export function AccountNotice() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 rounded-xl border bg-card p-6">
      <h1 className="font-display text-3xl font-bold">Shop as a guest</h1>
      <p className="text-pretty text-muted-foreground">You can browse and check out without creating an account.</p>
      <Button size="lg" className="h-11" render={<Link href="/" />}>Continue shopping</Button>
    </div>
  )
}
