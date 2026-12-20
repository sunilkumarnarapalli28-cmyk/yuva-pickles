'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { whatsappUrl } from '@/config/site'

export function CustomRequestForm() {
  const [error, setError] = useState('')

  function continueToWhatsApp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    const location = String(fields.get('location') ?? '').trim()
    const request = String(fields.get('request') ?? '').trim()

    if (!name || !location || request.length < 10) {
      setError(
        'Enter your name, city and country, and a short description of your request.',
      )

      const missingField = !name ? 'name' : !location ? 'location' : 'request'
      const input = event.currentTarget.elements.namedItem(missingField)
      if (input instanceof HTMLElement) input.focus()
      return
    }

    setError('')
    const message = [
      "Hi YUVA, I'd like to ask about a custom order.",
      '',
      `Name: ${name}`,
      `City and country: ${location}`,
      `Request: ${request}`,
    ].join('\n')

    window.location.assign(whatsappUrl(message))
  }

  return (
    <form
      onSubmit={continueToWhatsApp}
      className="grid gap-5 rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="custom-name">Your name</Label>
          <Input
            id="custom-name"
            name="name"
            autoComplete="name"
            required
            maxLength={80}
            className="h-11"
          />
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="custom-location">City and country</Label>
          <Input
            id="custom-location"
            name="location"
            required
            maxLength={120}
            className="h-11"
          />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="custom-request-details">What would you like?</Label>
        <Textarea
          id="custom-request-details"
          name="request"
          required
          rows={5}
          minLength={10}
          maxLength={500}
          placeholder="For example: 1 kg of boneless chicken pickle, less spicy, for next Saturday."
        />
      </div>

      <p id="custom-submit-note" className="text-sm text-muted-foreground">
        WhatsApp will open with your message filled in. Tap Send there to share
        it with Sunil.
      </p>

      {error && (
        <p className="text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      )}

      <Button
        type="submit"
        size="lg"
        aria-describedby="custom-submit-note"
        className="h-12 w-full sm:w-fit"
      >
        Continue to WhatsApp
      </Button>
    </form>
  )
}