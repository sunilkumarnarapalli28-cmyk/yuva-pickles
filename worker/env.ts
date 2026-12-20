import type { RazorpayLiveReceipt } from './razorpay-live'

/**
 * Everything the Worker reads from its environment. Secrets are set with
 * `wrangler secret put NAME` (or the Cloudflare dashboard) and never appear in the repo.
 * `docs/SETUP.md` lists where each value comes from.
 */
export interface Env {
  /** Static site (the `out` folder), bound by wrangler.jsonc. */
  ASSETS: { fetch(request: Request): Promise<Response> }

  /** Public site URL, e.g. https://yuva-pickels.yuvapickles.workers.dev (used in customer messages). */
  SITE_URL?: string

  /** Long random string. Sunil pastes it into /owner to unlock owner-only controls. SECRET. */
  OWNER_TOKEN?: string

  /** Apps Script web app URL bound to the private order Sheet, and its shared secret. SECRET. */
  SHEETS_WEBHOOK_URL?: string
  SHEETS_WEBHOOK_SECRET?: string

  /** Local Razorpay test credentials. Live keys are rejected by this integration. */
  RAZORPAY_TEST_KEY_ID?: string
  RAZORPAY_TEST_KEY_SECRET?: string

  /** Production runtime bindings. Select a single India reference for the first real order. */
  RAZORPAY_LIVE_KEY_ID?: string
  RAZORPAY_LIVE_KEY_SECRET?: string
  RAZORPAY_LIVE_WEBHOOK_SECRET?: string
  RAZORPAY_LIVE_CHECKOUT?: string
  RAZORPAY_PAYMENT_EVENTS?: { send(message: RazorpayLiveReceipt): Promise<void> }

  /** Delhivery One. Not verified for Sunil's account yet. */
  DELHIVERY_TOKEN?: string
  DELHIVERY_ORIGIN_PIN?: string
  /** 'S' surface (default) or 'E' express. */
  DELHIVERY_MODE?: string
  /** Override for staging, default https://track.delhivery.com */
  DELHIVERY_BASE_URL?: string

  /** WhatsApp Business Cloud API (Meta). */
  WHATSAPP_TOKEN?: string
  WHATSAPP_PHONE_NUMBER_ID?: string
  WHATSAPP_TEMPLATE_LANG?: string
  WHATSAPP_TEMPLATE_DELIVERY_CONFIRMED?: string
  WHATSAPP_TEMPLATE_INTERNATIONAL_QUOTE?: string
  WHATSAPP_TEMPLATE_EXPECTED_ARRIVAL?: string
  WHATSAPP_TEMPLATE_INDIA_ARRIVAL?: string

  /** SMS through MSG91 flow templates (DLT-registered for India). */
  MSG91_AUTH_KEY?: string
  MSG91_TEMPLATE_DELIVERY_CONFIRMED?: string
  MSG91_TEMPLATE_INTERNATIONAL_QUOTE?: string
  MSG91_TEMPLATE_EXPECTED_ARRIVAL?: string
  MSG91_TEMPLATE_INDIA_ARRIVAL?: string
}

export const sheetConfigured = (env: Env) => Boolean(env.SHEETS_WEBHOOK_URL && env.SHEETS_WEBHOOK_SECRET)
export const delhiveryConfigured = (env: Env) => Boolean(env.DELHIVERY_TOKEN && env.DELHIVERY_ORIGIN_PIN)
