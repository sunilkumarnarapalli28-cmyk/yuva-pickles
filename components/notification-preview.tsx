import { Badge } from '@/components/ui/badge'
import type { MessageTemplate } from '@/lib/notifications'

export function NotificationPreview({ template }: { template: MessageTemplate }) {
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 className="font-display text-lg font-semibold">{template.title}</h3>
        <Badge variant="secondary">Preview only, not sent</Badge>
      </div>
      <p className="mb-3 text-sm text-muted-foreground">{template.trigger}</p>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">WhatsApp</p>
          <pre className="rounded-lg bg-muted p-3 font-sans text-sm leading-relaxed break-words whitespace-pre-wrap">{template.whatsapp}</pre>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">SMS</p>
          <pre className="rounded-lg bg-muted p-3 font-sans text-sm leading-relaxed break-words whitespace-pre-wrap">{template.sms}</pre>
        </div>
      </div>
    </article>
  )
}
