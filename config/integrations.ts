/**
 * Public storefront integration settings.
 * NEXT_PUBLIC_* variables are built into the website in Cloudflare Workers Builds.
 * Keep API tokens and other credentials in Cloudflare Worker secrets.
 */

const env = (value: string | undefined) => value?.trim() ?? ''
const flag = (value: string | undefined) => env(value).toLowerCase() === 'true'

export interface GoogleFormConfig {
  formResponseUrl: string
  entries: Record<string, string>
}

export const integrations = {
  sheetTabs: {
    indiaOrders: 'India Orders',
    internationalOrders: 'International Orders',
    customRequests: 'Custom Requests',
  },

  /** Enable order saving after testing the full India checkout flow. */
  indiaOrders: {
    enabled: flag(process.env.NEXT_PUBLIC_ORDERS_ENABLED),
    endpoint: '/api/orders',
  },

  /** Live rates are on by default. Set NEXT_PUBLIC_SHIPPING_ENABLED=false to disable them. */
  shippingRates: {
    enabled: env(process.env.NEXT_PUBLIC_SHIPPING_ENABLED).toLowerCase() !== 'false',
    endpoint: '/api/shipping-rate',
  },

  /** International checkout prefills the order reference, cart summary, subtotal, and optionally country. */
  internationalForm: {
    viewFormUrl: env(process.env.NEXT_PUBLIC_INTL_FORM_URL),
    entries: {
      reference: '',
      cartSummary: '',
      productSubtotal: '',
    },
    countryEntry: '',
  },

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

  /** A form submission reports payment for Sunil to verify. */
  paymentReportedForm: {
    viewFormUrl: env(process.env.NEXT_PUBLIC_PAYMENT_FORM_URL),
    entries: {
      reference: '',
      expectedAmount: '',
    },
  },

  upi: {
    upiId: env(process.env.NEXT_PUBLIC_UPI_ID),
    payeeName: 'YUVA Homemade Pickles',
    /** Public image path, for example /images/payment/upi-qr.png. */
    qrImagePath: env(process.env.NEXT_PUBLIC_UPI_QR_PATH),
  },

  /** Display status for the international notification integration. */
  notifications: {
    enabled: flag(process.env.NEXT_PUBLIC_NOTIFICATIONS_ENABLED),
  },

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
  const form = integrations.internationalForm
  return Boolean(form.viewFormUrl && Object.values(form.entries).every(Boolean))
}

export function isUpiReady(): boolean {
  return Boolean(integrations.upi.upiId && integrations.upi.qrImagePath)
}

export function isPaymentFormReady(): boolean {
  const form = integrations.paymentReportedForm
  return Boolean(form.viewFormUrl && form.entries.reference && form.entries.expectedAmount)
}