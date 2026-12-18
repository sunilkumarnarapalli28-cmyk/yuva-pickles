/**
 * India shipping settings. This file is imported by both the storefront and the
 * Cloudflare Worker, so it must stay free of process.env and browser APIs.
 *
 * Live Delhivery One rates are looked up by the Worker (worker/delhivery.ts)
 * using secrets that never appear here. Dispatch PIN, token and billing mode
 * are Worker environment variables (see docs/SETUP.md).
 *
 * Access to Sunil's Delhivery account has NOT been verified. Until it is, or
 * when a destination cannot be quoted, orders are accepted with "Delivery
 * charge pending" and Sunil confirms the fee before the customer pays.
 */
export const shippingConfig = {
  provider: 'delhivery-one',

  /** Added to every parcel when working out weight. */
  packagingWeightGrams: 150,

  /**
   * Carrier dimensional rule: volumetric grams = (L x B x H in cm) / divisor x 1000.
   * Delhivery documents 5000 for surface and express parcels.
   */
  volumetricDivisor: 5000,

  /**
   * Shipping boxes Sunil actually uses, smallest first. The first box whose
   * `upToGrams` covers the parcel is used for the dimensional weight check.
   * Empty = only actual weight plus packaging is charged.
   * Example: [{ upToGrams: 1000, lengthCm: 20, breadthCm: 15, heightCm: 10 }]
   */
  parcelBoxes: [] as { upToGrams: number; lengthCm: number; breadthCm: number; heightCm: number }[],

  /**
   * Optional manual slabs (INR), used only when no live rate is available.
   * Leave empty to keep delivery "pending".
   * Example: [{ upToGrams: 500, charge: 60 }, { upToGrams: 1000, charge: 90 }]
   */
  manualSlabs: [] as { upToGrams: number; charge: number }[],
} as const
