import type { BangladeshLocationValues } from "@/components/molecules/BangladeshLocationSelects/BangladeshLocationSelects"

/**
 * Stored cart/customer address metadata uses `thana` for the upazila, while
 * the location selects work in `upazila`. These helpers are the only place
 * that translation happens — writing `upazila` straight into metadata (or
 * reading `thana` back out of it) silently drops the thana selection.
 */
export type BangladeshAddressMetadata = {
  division: string
  district: string
  thana: string
}

export const toLocationMetadata = (
  values: BangladeshLocationValues
): BangladeshAddressMetadata => ({
  division: values.division,
  district: values.district,
  thana: values.upazila,
})

export const fromLocationMetadata = (
  metadata: BangladeshAddressMetadata | null | undefined
): BangladeshLocationValues => ({
  division: metadata?.division ?? "",
  district: metadata?.district ?? "",
  upazila: metadata?.thana ?? "",
})

/** Split a single "Full Name" field into Medusa's first/last name pair. */
export const splitFullName = (fullName: string): { firstName: string; lastName: string } => {
  const parts = fullName.trim().split(/\s+/)
  if (parts.length <= 1) {
    const only = parts[0] ?? ""
    return { firstName: only, lastName: only }
  }
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") }
}
