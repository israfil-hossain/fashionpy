import { DEFAULT_DELIVERY_PRICING } from "@mercurjs/types"

import { TruckIcon } from "@/icons"

/**
 * Pre-checkout delivery + COD promise (SPEC-025): BD buyers decide on the
 * ৳80/120 charge and Cash on Delivery before they ever reach checkout, so
 * both are stated on the PDP and cart. Uses the platform default charges;
 * seller/offer overrides still apply inside checkout quoting.
 */
export const DeliveryChargeNote = ({
  currencyCode,
  className = "",
}: {
  currencyCode?: string | null
  className?: string
}) => {
  if (currencyCode && currencyCode.toLowerCase() !== "bdt") {
    return null
  }

  return (
    <div
      className={`flex flex-col gap-1.5 label-sm text-secondary ${className}`}
      data-testid="delivery-charge-note"
    >
      <span className="flex items-center gap-1.5">
        <TruckIcon size={16} color="currentColor" />
        Delivery: Inside Dhaka ৳{DEFAULT_DELIVERY_PRICING.dhaka_base} ·
        Outside Dhaka ৳{DEFAULT_DELIVERY_PRICING.outside_dhaka_base}
      </span>
      <span className="flex items-center gap-1.5">
        <TruckIcon size={16} color="currentColor" />
        Cash on Delivery available — pay when your order arrives
      </span>
    </div>
  )
}
