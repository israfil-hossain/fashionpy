"use client"

import { HttpTypes } from "@medusajs/types"

import { Chip } from '@/components/atoms/Chip/Chip';
import useUpdateSearchParams from "@/hooks/useUpdateSearchParams"

export const ProductVariants = ({
  product,
  selectedVariant,
  onSelectOption,
  isOptionDisabled,
}: {
  product: HttpTypes.StoreProduct
  selectedVariant: Record<string, string>
  // Local-state selection (PDP buy box): instant chip switches with no
  // router round-trip per tap. Omit to keep the URL-param behaviour.
  onSelectOption?: (optionKey: string, value: string) => void
  // Grey out values that cannot be bought with the current combination.
  isOptionDisabled?: (optionKey: string, value: string) => boolean
}) => {
  const updateSearchParams = useUpdateSearchParams()

  const setOptionValue = (optionId: string, value: string) => {
    if (!value) return
    if (onSelectOption) {
      onSelectOption(optionId, value)
    } else {
      updateSearchParams(optionId, value)
    }
  }

  return (
    <div
      className="my-4 space-y-2 scroll-mt-32"
      id="product-variants"
      data-testid="product-variants"
    >
      {(product.options || []).map(
        ({ id, title, values }: HttpTypes.StoreProductOption) => (
          <div key={id} data-testid={`product-variant-${title.toLowerCase()}`}>
            <span className="label-md text-secondary">{title}: </span>
            <span className="label-md text-primary" data-testid={`product-variant-selected-${title.toLowerCase()}`}>
              {selectedVariant[title.toLowerCase()]}
            </span>
            <div className="flex gap-2 mt-2" data-testid={`product-variant-options-${title.toLowerCase()}`}>
              {(values || []).map(
                ({
                  id,
                  value,
                }: Partial<HttpTypes.StoreProductOptionValue>) => (
                  <Chip
                    key={id}
                    disabled={isOptionDisabled?.(
                      title.toLowerCase(),
                      value || ""
                    )}
                    selected={selectedVariant[title.toLowerCase()] === value}
                    color={title === "Color"}
                    value={value}
                    onSelect={() =>
                      setOptionValue(title.toLowerCase(), value || "")
                    }
                    data-testid={`product-variant-chip-${title.toLowerCase()}-${value?.toLowerCase().replace(/\s+/g, '-')}`}
                  />
                )
              )}
            </div>
          </div>
        )
      )}
    </div>
  )
}
