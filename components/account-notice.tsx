import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { integrations } from '@/config/integrations'

export function AccountNotice({ mode }: { mode: 'login' | 'signup' }) {
  const enabled = integrations.accounts.enabled
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 rounded-xl border bg-card p-6">
      <h1 className="font-display text-3xl font-bold">{mode === 'login' ? 'Log in' : 'Create an account'}</h1>
      {!enabled && (
        <>
          <p className="text-muted-foreground text-pretty">
            Customer accounts are not switched on yet. Sunil will confirm what accounts should offer (order history,
            saved addresses) before they are connected, so nothing is collected here.
          </p>
          <p className="text-sm text-muted-foreground">You can order right now as a guest. No account needed.</p>
          <Button size="lg" className="h-11" render={<Link href="/" />}>Continue shopping</Button>
        </>
      )}
    </div>
  )
}
