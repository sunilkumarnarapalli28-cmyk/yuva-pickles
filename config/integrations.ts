/**
 * Editable storefront integration settings (browser side).
 *
 * Everything here is PUBLIC and ships disabled. Values are either edited below or
 * supplied as NEXT_PUBLIC_* build variables in Cloudflare Workers Builds.
 * Secrets (Google, Delhivery, WhatsApp, SMS, owner token) are NEVER placed here: they
 * live only as Worker secrets (see docs/SETUP.md and worker/env.ts).
 *
 * Note: this file reads process.env, so only the storefront may import it, never the Worker.
 */

const env = (value: string | undefined) => value?.trim() ?? ''
const flag = (value: string | undefined) => env(value).toLowerCase() === 'true'

export interface GoogleFormConfig {
  /** https://docs.google.com/forms/d/e/<FORM_ID>/formResponse */
  formResponseUrl: string
  /** Map of our field names to the form's `entry.<id>` names. Empty = not mapped yet. */
  entries: Record<string, string>
}

export const integrations = {
  /** Google Sheet tab names (used by docs and the Apps Script). */
  sheetTabs: {
    indiaOrders: 'India Orders',
    internationalOrders: 'International Orders',
    customRequests: 'Custom Requests',
  },

  /**
   * India orders: JSON POST to the Worker (worker/orders.ts), which prices the cart from
   * the catalog and writes the row to the private Sheet through Apps Script.
   * Switch on with NEXT_PUBLIC_ORDERS_ENABLED=true once the Worker secrets are set.
   */
  indiaOrders: {
    enabled: flag(process.env.NEXT_PUBLIC_ORDERS_ENABLED),
    endpoint: '/api/orders',
  },

  /** Live Delhivery rate lookup through the Worker. NEXT_PUBLIC_SHIPPING_ENABLED=true to try it. */
  shippingRates: {
    enabled: flag(process.env.NEXT_PUBLIC_SHIPPING_ENABLED),
    endpoint: '/api/shipping-rate',
  },

  /**
   * International orders: the customer continues in this Google Form. Only the reference,
   * cart summary, subtotal (and optionally country) are prefilled, never personal details.
   */
  internationalForm: {
    /** https://docs.google.com/forms/d/e/<FORM_ID>/viewform */
    viewFormUrl: env(process.env.NEXT_PUBLIC_INTL_FORM_URL),
    entries: {
      reference: '', // e.g. entry.1111111111
      cartSummary: '',
      productSubtotal: '',
    },
    /** Optional: prefill the country the customer already chose. */
    countryEntry: '',
  },

  /** Custom requests: Google Form -> "Custom Requests" response tab. */
  customRequestForm: {
    formResponseUrl: env(process.env.NEXT_PUBLIC_CUSTOM_FORM_URL),
    entries: {
      name: '',
      phone: '',
      email: '',
      location: '',
      request: '',
      orderReference: '',
      orderDetails: '',
      orderAmount: '',
    },
  } satisfies GoogleFormConfig,

  /**
   * "I've Paid" form (opens in a new tab with the order reference and expected
   * amount prefilled). It never asks for a UTR. A submission = "Payment reported".
   */
  paymentReportedForm: {
    viewFormUrl: env(process.env.NEXT_PUBLIC_PAYMENT_FORM_URL),
    entries: {
      reference: '', // e.g. entry.1234567890
      expectedAmount: '', // e.g. entry.0987654321
    },
  },

  /** India prepaid UPI. Placeholders are shown until Sunil supplies the real ID and QR. */
  upi: {
    upiId: env(process.env.NEXT_PUBLIC_UPI_ID),
    payeeName: 'YUVA Homemade Pickles',
    /** Path to Sunil's QR image under /public, e.g. /images/payment/upi-qr.png */
    qrImagePath: env(process.env.NEXT_PUBLIC_UPI_QR_PATH),
  },

  /**
   * Display only: whether WhatsApp/SMS sending has been connected in the Worker. The Worker
   * decides by its own secrets; this just labels the owner screen and review page.
   */
  notifications: {
    enabled: flag(process.env.NEXT_PUBLIC_NOTIFICATIONS_ENABLED),
  },

  /** Customer accounts stay off until an authentication provider is configured. */
  accounts: {
    provider: env(process.env.NEXT_PUBLIC_AUTH_PROVIDER),
    get enabled() {
      return Boolean(this.provider)
    },
  },
}

export function isGoogleFormReady(form: GoogleFormConfig): boolean {
  return Boolean(form.formResponseUrl) && Object.values(form.entries).every(Boolean)
}

export function isInternationalFormReady(): boolean {
  const f = integrations.internationalForm
  return Boolean(f.viewFormUrl && Object.values(f.entries).every(Boolean))
}

export function isUpiReady(): boolean {
  return Boolean(integrations.upi.upiId && integrations.upi.qrImagePath)
}

export function isPaymentFormReady(): boolean {
  const f = integrations.paymentReportedForm
  return Boolean(f.viewFormUrl && f.entries.reference && f.entries.expectedAmount)
}
