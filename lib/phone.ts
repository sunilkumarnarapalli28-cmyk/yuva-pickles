/** Returns the 10-digit Indian mobile number, or null when it is not valid. */
export function indianMobile(raw: string): string | null {
  const cleaned = raw.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '')
  return /^[6-9]\d{9}$/.test(cleaned) ? cleaned : null
}

/** Returns "+<country code><number>" or null when it is not valid. */
export function internationalMobile(raw: string): string | null {
  const cleaned = raw.replace(/[\s-]/g, '')
  return /^\+[1-9]\d{6,14}$/.test(cleaned) ? cleaned : null
}

/** Digits only with country code, as WhatsApp and SMS providers expect. */
export function providerNumber(region: 'india' | 'international', raw: string): string | null {
  if (region === 'india') {
    const local = indianMobile(raw)
    return local ? `91${local}` : null
  }
  const intl = internationalMobile(raw)
  return intl ? intl.slice(1) : null
}

export function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  return digits.length > 4 ? `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}` : '****'
}
