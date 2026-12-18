import type { Metadata } from 'next'
import { CustomRequestForm } from '@/components/custom-request-form'

export const metadata: Metadata = {
  title: 'Custom request',
  description: 'Ask YUVA for a pickle, snack or sweet that is not on the menu.',
}

export default function CustomRequestPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-10">
      <h1 className="mb-2 font-display text-3xl font-bold sm:text-4xl">Custom request</h1>
      <p className="mb-6 text-muted-foreground text-pretty">
        Need a different pickle, a larger quantity, or something for an occasion? Tell Sunil what you have in mind and he will reply on WhatsApp.
      </p>
      <CustomRequestForm />
    </div>
  )
}
