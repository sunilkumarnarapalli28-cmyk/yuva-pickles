import type { Metadata } from 'next'
import { AccountNotice } from '@/components/account-notice'

export const metadata: Metadata = { title: 'Log in' }

export default function LoginPage() {
  return (
    <div className="px-4 py-10">
      <AccountNotice mode="login" />
    </div>
  )
}
