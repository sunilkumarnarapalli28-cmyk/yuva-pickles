'use client'

import { useState } from 'react'
import { Loader2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { submitCustomRequest, type SubmitResult } from '@/lib/submit'
import { whatsappUrl } from '@/config/site'

const empty = { name: '', phone: '', email: '', location: '', request: '' }

export function CustomRequestForm() {
  const [values, setValues] = useState(empty)
  const [errors, setErrors] = useState<Partial<Record<keyof typeof empty, string>>>({})
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<SubmitResult | null>(null)

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [k]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: typeof errors = {}
    if (values.name.trim().length < 2) found.name = 'Enter your name'
    if (values.phone.replace(/\D/g, '').length < 8) found.phone = 'Enter a phone number we can WhatsApp'
    if (values.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) found.email = 'Enter a valid email'
    if (values.location.trim().length < 2) found.location = 'Tell us your city and country'
    if (values.request.trim().length < 10) found.request = 'Describe what you need (at least a few words)'
    setErrors(found)
    if (Object.keys(found).length) {
      document.getElementById(`cr-${Object.keys(found)[0]}`)?.focus()
      return
    }
    setBusy(true)
    const result = await submitCustomRequest({ ...values, orderReference: '', orderDetails: '', orderAmount: '' })
    setBusy(false)
    setOutcome(result)
    if (result.mode === 'sent') setValues(empty)
  }

  const err = (k: keyof typeof empty) =>
    errors[k] ? <p id={`cr-${k}-err`} className="text-xs font-medium text-destructive" role="alert">{errors[k]}</p> : null

  if (outcome && outcome.mode !== 'failed') {
    return (
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-6" role="status">
        <h2 className="font-display text-2xl font-semibold">
          {outcome.mode === 'sent' ? 'Request sent. Thank you!' : 'Draft preview: request not sent'}
        </h2>
        <p className="text-muted-foreground">
          {outcome.mode === 'sent'
            ? 'Sunil will get back to you on WhatsApp soon.'
            : outcome.message}
        </p>
        <Button variant="outline" className="h-11 w-fit" onClick={() => setOutcome(null)}>Edit request</Button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cr-name">Your name</Label>
          <Input id="cr-name" className="h-11" autoComplete="name" value={values.name} onChange={set('name')} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'cr-name-err' : undefined} />
          {err('name')}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cr-phone">WhatsApp number</Label>
          <Input id="cr-phone" className="h-11" type="tel" inputMode="tel" autoComplete="tel" value={values.phone} onChange={set('phone')} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'cr-phone-err' : undefined} />
          {err('phone')}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cr-email">Email <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="cr-email" className="h-11" type="email" autoComplete="email" value={values.email} onChange={set('email')} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'cr-email-err' : undefined} />
          {err('email')}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cr-location">City and country</Label>
          <Input id="cr-location" className="h-11" autoComplete="address-level2" value={values.location} onChange={set('location')} aria-invalid={Boolean(errors.location)} aria-describedby={errors.location ? 'cr-location-err' : undefined} />
          {err('location')}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cr-request">What would you like?</Label>
        <Textarea id="cr-request" rows={5} value={values.request} onChange={set('request')} placeholder="For example: 1 kg boneless chicken pickle with less oil, ready before 5 January" aria-invalid={Boolean(errors.request)} aria-describedby={errors.request ? 'cr-request-err' : undefined} />
        {err('request')}
      </div>
      {outcome?.mode === 'failed' && (
        <p className="text-sm font-medium text-destructive" role="alert">
          {outcome.message}{' '}
          <a className="underline" href={whatsappUrl('Hi YUVA, I would like to make a custom request.')} target="_blank" rel="noopener noreferrer">WhatsApp Sunil</a>
        </p>
      )}
      <Button type="submit" size="lg" className="h-12 w-full text-base sm:w-fit" disabled={busy}>
        {busy && <Loader2Icon className="animate-spin" />}
        Send request
      </Button>
    </form>
  )
}
