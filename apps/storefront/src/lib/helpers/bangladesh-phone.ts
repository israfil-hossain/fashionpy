/**
 * Bangladeshi mobile validation for checkout/account forms. A BD mobile is
 * `01[3-9]XXXXXXXX` nationally, or the same number with the `+880` / `880`
 * country prefix. Spaces, dashes and parentheses are ignored.
 */
export const BANGLADESH_PHONE_PATTERN = /^(\+880|880|0)1[3-9]\d{8}$/

const stripPhoneFormatting = (value: string): string =>
  value.replace(/[\s\-()]/g, "")

/** Canonical `+8801XXXXXXXXX` form, or null when not a BD mobile. */
export const normalizeBangladeshPhone = (value?: string | null): string | null => {
  if (!value) return null
  const cleaned = stripPhoneFormatting(value.trim())
  if (!BANGLADESH_PHONE_PATTERN.test(cleaned)) return null
  const national = cleaned.startsWith("+880")
    ? cleaned.slice(4)
    : cleaned.startsWith("880")
      ? cleaned.slice(3)
      : cleaned.startsWith("0")
        ? cleaned.slice(1)
        : cleaned
  return `+880${national}`
}

export const isValidBangladeshPhone = (value?: string | null): boolean =>
  normalizeBangladeshPhone(value) !== null

/**
 * Checkout phone rule: strict for Bangladesh, otherwise any plausible
 * international number (7–15 digits, optional leading `+`).
 */
export const isValidCheckoutPhone = (
  value?: string | null,
  countryCode?: string | null
): boolean => {
  if (!value?.trim()) return false
  if ((countryCode ?? "bd").toLowerCase() === "bd") {
    return isValidBangladeshPhone(value)
  }
  const cleaned = stripPhoneFormatting(value.trim())
  return /^\+?\d{7,15}$/.test(cleaned)
}
