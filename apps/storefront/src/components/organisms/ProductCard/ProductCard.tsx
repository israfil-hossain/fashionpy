"use client"

import Image from "next/image"
import { HttpTypes } from "@medusajs/types"
import { cn } from "@/lib/utils"
import LocalizedClientLink from "@/components/molecules/LocalizedLink/LocalizedLink"
import { WishlistButton } from "@/components/cells/WishlistButton/WishlistButton"
import { getProductPrice } from "@/lib/helpers/get-product-price"
import { buildAnalyticsItem, trackEvent } from "@/lib/analytics/track"
import { Product } from "@/types/product"

export const ProductCard = ({
  product,
  className,
}: {
  product: HttpTypes.StoreProduct | Product,
  className?: string
}) => {
  if (!product) {
    return null
  }

  const { cheapestPrice } = getProductPrice({ product: product as HttpTypes.StoreProduct })

  // Compute discount percentage from numeric prices
  let discountPct: number | null = null
  if (
    cheapestPrice?.original_price_number &&
    cheapestPrice?.calculated_price_number &&
    cheapestPrice.original_price_number > cheapestPrice.calculated_price_number
  ) {
    discountPct = Math.round(
      ((cheapestPrice.original_price_number -
        cheapestPrice.calculated_price_number) /
        cheapestPrice.original_price_number) *
        100
    )
  }

  const productName = String(product.title || "Product")

  const handleSelect = () => {
    trackEvent("select_item", {
      item_list_id: "product_card",
      items: [
        buildAnalyticsItem({
          id: String(product.id),
          name: productName,
          price: cheapestPrice?.calculated_price_number,
          category:
            "categories" in product
              ? product.categories?.[0]?.name
              : undefined
        })
      ]
    })
  }

  const thumbnail = product.thumbnail ? decodeURIComponent(product.thumbnail) : null
  const gallery = "images" in product ? product.images ?? [] : []
  const secondUrl = product.thumbnail
    ? gallery.map(image => image.url).find(url => url && url !== product.thumbnail)
    : null
  const secondImage = secondUrl ? decodeURIComponent(secondUrl) : null
  const imageSizes =
    "(min-width: 1280px) 300px, (min-width: 768px) 220px, 50vw"

  return (
    <div
      className={cn(
        "group relative w-full rounded-lg p-0 bg-white flex flex-col gap-2",
        className
      )}
      data-testid="product-card"
      data-product-handle={product.handle}
    >
      <div
        className="relative w-full aspect-square rounded-t-lg overflow-hidden bg-gray-100"
        data-testid="product-card-image-container"
      >
        <LocalizedClientLink
          href={`/products/${product.handle}`}
          draggable={false}
          aria-label={`View ${productName}`}
          title={`View ${productName}`}
          data-testid="product-card-link"
          onClick={handleSelect}
        >
          <div className="absolute inset-0">
            {thumbnail ? (
              <>
                <Image
                  priority
                  fetchPriority="high"
                  draggable={false}
                  src={thumbnail}
                  alt={`${productName} image`}
                  fill
                  sizes={imageSizes}
                  className={cn(
                    "object-contain object-center transition-opacity duration-300 ease-out motion-reduce:transition-none",
                    secondImage &&
                      "group-hover:opacity-0 group-focus-within:opacity-0"
                  )}
                  data-testid="product-card-image"
                />
                {secondImage && (
                  <Image
                    src={secondImage}
                    draggable={false}
                    alt=""
                    aria-hidden="true"
                    fill
                    sizes={imageSizes}
                    className="object-contain object-center opacity-0 transition-opacity duration-300 ease-out group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none"
                    data-testid="product-card-image-hover"
                  />
                )}
              </>
            ) : (
              <Image
                priority
                fetchPriority="high"
                src="/images/placeholder.svg"
                alt={`${productName} image placeholder`}
                fill
                sizes={imageSizes}
                className="object-contain object-center"
                data-testid="product-card-image"
              />
            )}
          </div>
          {discountPct !== null && (
            <span
              className="absolute top-2 left-2 bg-red-600 text-white text-xs font-bold px-2 py-1 rounded"
            >
              -{discountPct}% OFF
            </span>
          )}
        </LocalizedClientLink>
        <div
          className="absolute right-2 top-2 z-10"
          data-testid="product-card-wishlist"
        >
          <WishlistButton productId={String(product.id)} />
        </div>
      </div>
      <LocalizedClientLink
        href={`/products/${product.handle}`}
        draggable={false}
        aria-label={`Go to ${productName} page`}
        title={`Go to ${productName} page`}
        onClick={handleSelect}
      >
        <div className="p-3">
          <h3 className="line-clamp-2 text-sm font-medium">{product.title}</h3>
          <div className="flex items-center gap-1.5 mt-1">
            <p className="font-medium text-primary">{cheapestPrice?.calculated_price}</p>
            {cheapestPrice?.original_price_number &&
              cheapestPrice.calculated_price_number <
                cheapestPrice.original_price_number && (
                <span className="text-xs text-gray-500 line-through mr-1">
                  {cheapestPrice.original_price}
                </span>
              )}
            {discountPct !== null && (
              <span className="text-xs text-green-600">{`-${discountPct}% OFF`}</span>
            )}
          </div>
        </div>
      </LocalizedClientLink>
    </div>
  )
}
