import { isIndia, isKnownCountry } from '../lib/countries'
import { buildOrder, itemsSummary } from '../lib/orders'
import { priceItems } from '../lib/order-pricing'
import { internationalMobile, providerNumber } from '../lib/phone'
import { inr } from '../lib/pricing'
import { sheetConfigured, type Env } from './env'
import { cleanText, fail, json, readJson, sameOrigin, sha256Hex } from './http'
import { sendSmsTemplate, sendWhatsAppTemplate } from './notify'
import { sheetCall, type ChannelState, type NotificationLogRow, type SheetOrder } from './sheets'

interface InternationalEnv extends Env {
  INTERNATIONAL_OWNER_PHONE?: string
  WHATSAPP_TEMPLATE_INTERNATIONAL_OWNER_ALERT?: string
  MSG91_TEMPLATE_INTERNATIONAL_OWNER_ALERT?: string
  WHATSAPP_TEMPLATE_INTERNATIONAL_SHEET_QUOTE?: string
}

interface BackgroundTasks {
  waitUntil(promise: Promise<unknown>): void
}

type OrderStatus = Pick<
  SheetOrder,
  'reference' | 'items' | 'subtotal' | 'cargoCharge' | 'total' | 'expectedArrival' | 'status'
>

type Notification = {
  event: 'international-owner-alert' | 'international-sheet-quote'
  to: string | null
  whatsappTemplate: string | undefined
  whatsappParams: string[]
  sms?: { template: string | undefined; vars: string[] }
}

type Claim =
  | { state: 'new' }
  | { state: 'retry' | 'done' | 'in-progress'; row: NotificationLogRow }

const REFERENCE = /^YUVA-INTL-\d{6}-[A-Z0-9]{4,8}$/
const TOKEN = /^[a-f0-9]{64}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function readIdentity(body: Record<string, unknown>) {
  const { reference, trackingToken } = body
  if (
    typeof reference !== 'string' || !REFERENCE.test(reference) ||
    typeof trackingToken !== 'string' || !TOKEN.test(trackingToken)
  ) {
    return null
  }
  return { reference, trackingToken }
}

function privateStatus(env: Env, reference: string, trackingTokenHash: string) {
  return sheetCall<{ found: boolean; order?: OrderStatus }>(
    env,
    'getInternationalOrderStatus',
    { reference, trackingTokenHash },
  )
}

async function notify(env: Env, reference: string, message: Notification) {
  const revision = message.event === 'international-owner-alert'
    ? 'saved'
    : (await sha256Hex(JSON.stringify([message.to, ...message.whatsappParams]))).slice(0, 20)
  const key = `${reference}|${message.event}|${revision}`
  const claim = await sheetCall<Claim>(env, 'claimNotification', {
    key, reference, event: message.event,
  })
  if (!claim.ok) return false
  if (claim.data.state === 'done' || claim.data.state === 'in-progress') return true

  const previous = claim.data.state === 'new' ? undefined : claim.data.row
  const skippedSms: ChannelState = {
    status: 'not-applicable',
    detail: 'Customer quote is sent by WhatsApp.',
  }
  const smsResult = message.sms
    ? previous?.sms.status === 'sent'
      ? previous.sms
      : sendSmsTemplate(env, message.sms.template, message.to, message.sms.vars)
    : skippedSms
  const [whatsapp, sms] = await Promise.all([
    previous?.whatsapp.status === 'sent'
      ? previous.whatsapp
      : sendWhatsAppTemplate(env, message.whatsappTemplate, message.to, message.whatsappParams),
    smsResult,
  ])
  const recorded = await sheetCall(env, 'recordNotification', { key, whatsapp, sms })
  return recorded.ok && whatsapp.status === 'sent' && (!message.sms || sms.status === 'sent')
}

export async function handleInternationalCreate(
  request: Request,
  env: InternationalEnv,
  ctx: BackgroundTasks,
): Promise<Response> {
  if (!sameOrigin(request)) return fail('Not allowed.', 403)
  if (!sheetConfigured(env)) return fail('International ordering is unavailable right now.', 503)

  const body = await readJson(request)
  if (!body) return fail('Invalid request.')
  const identity = readIdentity(body)
  if (!identity) return fail('Invalid order reference or tracking token.')

  if (body.whatsappConsent !== true) {
    return fail('Please agree to receive the order quote on WhatsApp.', 422)
  }
  if (!body.customer || typeof body.customer !== 'object' || Array.isArray(body.customer)) {
    return fail('Enter your delivery details.', 422)
  }

  const raw = body.customer as Record<string, unknown>
  const phone = internationalMobile(cleanText(raw.phone, 30))
  const customer = {
    name: cleanText(raw.name, 120),
    phone: phone ?? '',
    email: cleanText(raw.email, 160),
    country: cleanText(raw.country, 100),
    address: cleanText(raw.address, 400),
    city: cleanText(raw.city, 100),
    state: cleanText(raw.state, 80),
    postal: cleanText(raw.postal, 30),
  }
  if (
    customer.name.length < 2 || !phone || !EMAIL.test(customer.email) ||
    customer.address.length < 8 || customer.city.length < 2 ||
    !isKnownCountry(customer.country) || isIndia(customer.country)
  ) {
    return fail('Check your delivery details and WhatsApp country code.', 422)
  }

  const priced = priceItems(body.items)
  if (!priced.ok) return fail(priced.error, 422)

  const order = buildOrder({
    reference: identity.reference,
    region: 'international',
    customer,
    lines: priced.lines,
    totals: priced.totals,
    deliveryCharge: null,
  })
  order.status = 'Request received'
  const items = itemsSummary(order)
  const trackingTokenHash = await sha256Hex(identity.trackingToken)

  const saved = await sheetCall<{ duplicate: boolean }>(env, 'createInternationalOrder', {
    order: {
      reference: order.reference,
      createdAt: order.createdAt,
      ...customer,
      items,
      subtotal: order.subtotal,
      trackingTokenHash,
    },
  })
  if (!saved.ok) {
    if (saved.error === 'The order reference is already in use.') {
      return fail('This order reference is already in use.', 409, { code: 'reference_conflict' })
    }
    console.error('createInternationalOrder failed', saved.error)
    return fail('We could not confirm the order. Please try again with the same reference.', 502)
  }

  const savedDetails = saved.data.duplicate ? undefined : { ...customer, items, subtotal: order.subtotal }
  ctx.waitUntil(notifySunil(env, order.reference, savedDetails).catch((error) => {
    console.error('International order alert failed', order.reference, error)
  }))

  if (saved.data.duplicate) {
    const result = await privateStatus(env, order.reference, trackingTokenHash)
    if (!result.ok || !result.data.found || !result.data.order) {
      return fail('Your order is saved. Try again to load the current status.', 502)
    }
    return json({ ok: true, duplicate: true, tracking: result.data.order })
  }

  const tracking: OrderStatus = {
    reference: order.reference,
    items,
    subtotal: order.subtotal,
    cargoCharge: null,
    total: null,
    expectedArrival: '',
    status: order.status,
  }
  return json({ ok: true, duplicate: false, tracking })
}

async function notifySunil(
  env: InternationalEnv,
  reference: string,
  details?: Pick<SheetOrder, 'name' | 'country' | 'phone' | 'items' | 'subtotal'>,
) {
  if (!details) {
    const loaded = await sheetCall<{ found: boolean; order?: SheetOrder }>(
      env, 'getOrder', { reference },
    )
    if (!loaded.ok || !loaded.data.found || !loaded.data.order) {
      throw new Error('Could not load the saved order for the owner alert.')
    }
    details = loaded.data.order
  }

  const accepted = await notify(env, reference, {
    event: 'international-owner-alert',
    to: providerNumber('international', env.INTERNATIONAL_OWNER_PHONE ?? ''),
    whatsappTemplate: env.WHATSAPP_TEMPLATE_INTERNATIONAL_OWNER_ALERT,
    whatsappParams: [
      reference,
      details.name,
      details.country,
      details.phone,
      details.items,
      inr(details.subtotal),
    ],
    sms: {
      template: env.MSG91_TEMPLATE_INTERNATIONAL_OWNER_ALERT,
      vars: [reference, details.country, inr(details.subtotal)],
    },
  })
  if (!accepted) console.error('International owner alert was not confirmed', reference)
}

export async function handleInternationalStatus(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request)) return fail('Not allowed.', 403)
  const body = await readJson(request, 1024)
  const identity = body && readIdentity(body)
  if (!identity) return fail('Order link not found.', 404)

  const result = await privateStatus(env, identity.reference, await sha256Hex(identity.trackingToken))
  if (!result.ok) return fail('Order status is temporarily unavailable.', 502)
  if (!result.data.found || !result.data.order) return fail('Order link not found.', 404)
  return json({ ok: true, tracking: result.data.order })
}

export async function handleInternationalQuote(
  request: Request,
  env: InternationalEnv,
): Promise<Response> {
  const body = await readJson(request, 2048)
  const secret = env.SHEETS_WEBHOOK_SECRET
  if (
    !secret || typeof body?.secret !== 'string' ||
    await sha256Hex(body.secret) !== await sha256Hex(secret)
  ) {
    return fail('Unauthorized.', 401)
  }

  const { reference } = body
  if (typeof reference !== 'string' || !REFERENCE.test(reference)) {
    return fail('Invalid international order reference.')
  }

  const result = await sheetCall<{ found: boolean; order?: SheetOrder }>(
    env, 'getOrder', { reference },
  )
  if (!result.ok) return fail('Could not load that order.', 502)
  if (!result.data.found || !result.data.order) return fail('Order not found.', 404)

  const order = result.data.order
  if (['Paid', 'Shipped', 'Delivered', 'Cancelled'].includes(order.status)) {
    return json({ ok: true, skipped: true })
  }
  if (
    order.cargoCharge === null || order.cargoCharge < 0 ||
    order.total === null || !order.expectedArrival.trim()
  ) {
    return fail('Enter the cargo charge and expected arrival first.', 422)
  }

  const accepted = await notify(env, reference, {
    event: 'international-sheet-quote',
    to: providerNumber('international', order.phone),
    whatsappTemplate: env.WHATSAPP_TEMPLATE_INTERNATIONAL_SHEET_QUOTE,
    whatsappParams: [
      order.name.split(/\s+/)[0],
      reference,
      inr(order.subtotal),
      inr(order.cargoCharge),
      inr(Math.round(order.total * 100) / 100),
      order.expectedArrival,
    ],
  })
  return accepted ? json({ ok: true }) : fail('WhatsApp quote could not be confirmed.', 502)
}