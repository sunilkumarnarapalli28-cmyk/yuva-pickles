import type { Env } from './env'
import { fetchWithTimeout } from './http'
import type { MessageTemplate, NotificationEvent } from '../lib/notifications'

export type ChannelStatus = 'sent' | 'failed' | 'not-configured'

export interface ChannelResult {
  status: ChannelStatus
  detail: string
}

type Sendable = Exclude<NotificationEvent, 'order-received'>

function waTemplateName(env: Env, event: Sendable): string | undefined {
  return {
    'delivery-confirmed': env.WHATSAPP_TEMPLATE_DELIVERY_CONFIRMED,
    'international-quote': env.WHATSAPP_TEMPLATE_INTERNATIONAL_QUOTE,
    'expected-arrival': env.WHATSAPP_TEMPLATE_EXPECTED_ARRIVAL,
    'india-arrival': env.WHATSAPP_TEMPLATE_INDIA_ARRIVAL,
  }[event]
}

function smsTemplateId(env: Env, event: Sendable): string | undefined {
  return {
    'delivery-confirmed': env.MSG91_TEMPLATE_DELIVERY_CONFIRMED,
    'international-quote': env.MSG91_TEMPLATE_INTERNATIONAL_QUOTE,
    'expected-arrival': env.MSG91_TEMPLATE_EXPECTED_ARRIVAL,
    'india-arrival': env.MSG91_TEMPLATE_INDIA_ARRIVAL,
  }[event]
}

const waParam = (value: string) =>
  value.replace(/[\r\n\t]+/g, ' | ').replace(/ {2,}/g, ' ').trim().slice(0, 900) || '-'

export async function sendWhatsApp(
  env: Env,
  event: NotificationEvent,
  to: string | null,
  template: MessageTemplate,
): Promise<ChannelResult> {
  if (event === 'order-received') {
    return { status: 'not-configured', detail: 'No WhatsApp template for this event.' }
  }
  return sendWhatsAppTemplate(env, waTemplateName(env, event), to, template.waParams)
}

export async function sendWhatsAppTemplate(
  env: Env,
  name: string | undefined,
  to: string | null,
  params: string[],
): Promise<ChannelResult> {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID || !name) {
    return { status: 'not-configured', detail: 'WhatsApp is not connected yet.' }
  }
  if (!to) return { status: 'failed', detail: 'The WhatsApp number is not valid.' }

  try {
    const response = await fetchWithTimeout(
      `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.WHATSAPP_TOKEN}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'template',
          template: {
            name,
            language: { code: env.WHATSAPP_TEMPLATE_LANG || 'en' },
            components: [{
              type: 'body',
              parameters: params.map((value) => ({ type: 'text', text: waParam(value) })),
            }],
          },
        }),
      },
    )
    const data = (await response.json().catch(() => null)) as {
      messages?: { id?: string }[]
      error?: { message?: string }
    } | null

    if (response.ok && data?.messages?.[0]?.id) {
      return { status: 'sent', detail: `Accepted by WhatsApp (${data.messages[0].id}).` }
    }
    return {
      status: 'failed',
      detail: (data?.error?.message ?? `WhatsApp returned ${response.status}.`).slice(0, 200),
    }
  } catch {
    return { status: 'failed', detail: 'Could not reach WhatsApp.' }
  }
}

export async function sendSms(
  env: Env,
  event: NotificationEvent,
  to: string | null,
  template: MessageTemplate,
): Promise<ChannelResult> {
  if (event === 'order-received') {
    return { status: 'not-configured', detail: 'No SMS template for this event.' }
  }
  return sendSmsTemplate(env, smsTemplateId(env, event), to, template.smsVars)
}

export async function sendSmsTemplate(
  env: Env,
  templateId: string | undefined,
  to: string | null,
  vars: string[],
): Promise<ChannelResult> {
  if (!env.MSG91_AUTH_KEY || !templateId) {
    return { status: 'not-configured', detail: 'SMS is not connected yet.' }
  }
  if (!to) return { status: 'failed', detail: 'The SMS number is not valid.' }

  const recipient: Record<string, string> = { mobiles: to }
  vars.forEach((value, i) => {
    recipient[`VAR${i + 1}`] = value.slice(0, 200)
  })

  try {
    const response = await fetchWithTimeout('https://control.msg91.com/api/v5/flow', {
      method: 'POST',
      headers: {
        authkey: env.MSG91_AUTH_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        template_id: templateId,
        short_url: '0',
        recipients: [recipient],
      }),
    })
    const data = (await response.json().catch(() => null)) as {
      type?: string
      message?: string
    } | null

    if (response.ok && data?.type === 'success') {
      return { status: 'sent', detail: 'Accepted by the SMS provider.' }
    }
    return {
      status: 'failed',
      detail: (data?.message ?? `SMS provider returned ${response.status}.`).slice(0, 200),
    }
  } catch {
    return { status: 'failed', detail: 'Could not reach SMS provider.' }
  }
}
