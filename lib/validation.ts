import { indianMobile } from './phone'

export const indianStates = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
]

export interface IndiaDetails {
  name: string
  phone: string
  email: string
  address: string
  city: string
  state: string
  postal: string
}

export type DetailErrors = Partial<Record<keyof IndiaDetails, string>>

export const isPincode = (v: string) => /^[1-9]\d{5}$/.test(v.trim())

/** Shared by the checkout form and the Worker, so the rules cannot drift apart. */
export function validateIndiaDetails(d: IndiaDetails): DetailErrors {
  const e: DetailErrors = {}
  if (d.name.trim().length < 2 || d.name.length > 80) e.name = 'Enter your full name'
  if (!indianMobile(d.phone)) e.phone = 'Enter a 10-digit Indian mobile number'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim()) || d.email.length > 120) e.email = 'Enter a valid email address'
  if (d.address.trim().length < 8 || d.address.length > 300) e.address = 'Enter your full delivery address'
  if (d.city.trim().length < 2 || d.city.length > 80) e.city = 'Enter your city'
  if (!indianStates.includes(d.state)) e.state = 'Choose your state'
  if (!isPincode(d.postal)) e.postal = 'Enter a 6-digit PIN code'
  return e
}
