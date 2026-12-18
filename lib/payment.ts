import type { Region } from './orders'

export type PaymentOption = 'upi' | 'whatsapp-payment-link'

export interface PaymentPlan {
  options: PaymentOption[]
  headline: string
  detail: string
}

/**
 * Which payment options apply. Recomputed whenever the country or the delivery
 * quote changes. COD is intentionally not offered anywhere.
 */
export function paymentPlan(region: Region, totalConfirmed: boolean): PaymentPlan {
  if (region === 'india') {
    return totalConfirmed
      ? {
          options: ['upi'],
          headline: 'Prepaid UPI',
          detail: 'After you place the order, pay by UPI and tap "I\'ve paid". Cash on delivery is not available.',
        }
      : {
          options: [],
          headline: 'Prepaid UPI, after the delivery charge is confirmed',
          detail: 'Sunil confirms your delivery charge first and messages you the final total. Nothing is due yet.',
        }
  }
  return {
    options: ['whatsapp-payment-link'],
    headline: 'Secure payment link on WhatsApp',
    detail: 'YUVA confirms the cargo charge, then sends your full total and a payment link on WhatsApp.',
  }
}
