import type { Metadata } from 'next'
import { AccountNotice } from '@/components/account-notice'

export const metadata: Metadata = { title: 'Sign up' }

export default function SignupPage() {
  return (
    <div className="px-4 py-10">
      <AccountNotice mode="signup" />
    </div>
  )
}
