/**
 * Business-level settings. Edit here; nothing in the UI hard-codes these values.
 */
export const siteConfig = {
  name: 'YUVA Homemade Pickles',
  shortName: 'YUVA',
  tagline: 'Tastes like home',
  description:
    'Homemade veg and non-veg pickles, snacks and sweets from YUVA. Freshly made when you order, shipped across India and abroad.',

  /** While true: shows the draft banner, adds noindex, and keeps live services off. */
  draftMode: true,

  contact: {
    whatsappNumber: '918184897219', // digits only, with country code
    whatsappDisplay: '+91 8184897219',
    email: 'sunilkumarnarapalli28@gmail.com',
  },

  /** Clearly marked placeholders for details Sunil has not supplied yet. */
  placeholders: {
    shopAddress: '[Shop address to be added]',
    fssaiNumber: '[FSSAI licence number to be added]',
  },

  limits: {
    maxQuantityPerLine: 20,
  },
} as const

export function whatsappUrl(message?: string): string {
  const base = `https://wa.me/${siteConfig.contact.whatsappNumber}`
  return message ? `${base}?text=${encodeURIComponent(message)}` : base
}
