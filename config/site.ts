/** Business settings and public contact details for the storefront. */
export const siteConfig = {
  name: 'YUVA Homemade Pickles',
  shortName: 'YUVA',
  tagline: 'Tastes like home',
  description:
    'Homemade veg and non-veg pickles, snacks and sweets from YUVA. Freshly made when you order, shipped across India and abroad.',

  /** Review mode keeps search indexing off. Checkout is configured separately. */
  draftMode: true,

  contact: {
    whatsappNumber: '918184897219',
    whatsappDisplay: '+91 8184897219',
    email: 'sunilkumarnarapalli28@gmail.com',
  },

  business: {
    shippingOrigin: 'Visakhapatnam, Andhra Pradesh',
    shopAddress: process.env.NEXT_PUBLIC_SHOP_ADDRESS?.trim() ?? '',
    fssaiNumber: process.env.NEXT_PUBLIC_FSSAI_NUMBER?.trim() ?? '',
  },

  limits: {
    maxQuantityPerLine: 20,
  },
} as const

export function whatsappUrl(message?: string): string {
  const base = `https://wa.me/${siteConfig.contact.whatsappNumber}`
  return message ? `${base}?text=${encodeURIComponent(message)}` : base
}