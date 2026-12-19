import { shippingConfig } from '../config/shipping'
import type { Totals } from './pricing'

export const deliveryServices = {
  surface: 'Surface Shipping',
  express: 'Express Shipping',
} as const

export type DeliveryService = keyof typeof deliveryServices

export function isDeliveryService(value: unknown): value is DeliveryService {
  return value === 'surface' || value === 'express'
}

/** Product weight plus the packaging allowance. */
export function parcelGrams(totals: Pick<Totals, 'grams'>): number {
  return totals.grams + shippingConfig.packagingWeightGrams
}

/** Chargeable weight is the greater of packed weight and configured volumetric weight. */
export function chargeableGrams(totals: Pick<Totals, 'grams'>): number {
  const actual = parcelGrams(totals)
  const boxes = [...shippingConfig.parcelBoxes].sort((a, b) => a.upToGrams - b.upToGrams)

  if (!boxes.length) return actual

  const box = boxes.find((b) => actual <= b.upToGrams) ?? boxes[boxes.length - 1]
  const volumetric = Math.ceil(
    ((box.lengthCm * box.breadthCm * box.heightCm) / shippingConfig.volumetricDivisor) * 1000,
  )

  return Math.max(actual, volumetric)
}

export function manualDeliveryCharge(totals: Pick<Totals, 'grams'>): number | null {
  const slabs = [...shippingConfig.manualSlabs].sort((a, b) => a.upToGrams - b.upToGrams)

  if (!slabs.length) return null

  const grams = parcelGrams(totals)
  const slab = slabs.find((s) => grams <= s.upToGrams)
  return slab ? slab.charge : null
}