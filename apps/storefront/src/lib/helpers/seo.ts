import { HttpTypes } from "@medusajs/types"
import { Metadata } from "next"
import { headers } from "next/headers"

import { listRegions } from "@/lib/data/regions"
import {
  buildHreflangAlternates,
  getStorefrontLocales,
} from "@/lib/helpers/hreflang"
import { defaultOgImage } from "@/lib/helpers/og-image"
import { stripHtml } from "@/lib/helpers/structured-data"
import { getProductPrice } from "@/lib/helpers/get-product-price"

export const generateProductMetadata = async (
  product: HttpTypes.StoreProduct,
  locale: string
): Promise<Metadata> => {
  const headersList = await headers()
  const host = headersList.get("host")
  const protocol = headersList.get("x-forwarded-proto") || "https"
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || `${protocol}://${host}`

  let locales: string[] = []
  try {
    locales = getStorefrontLocales(await listRegions())
  } catch {
    locales = [locale]
  }

  const { canonical, languages } = buildHreflangAlternates({
    baseUrl,
    path: `/products/${product?.handle}`,
    locale,
    locales,
  })

  const images = product?.thumbnail
    ? [
        {
          url: product.thumbnail,
          width: 1200,
          height: 630,
          alt: product?.title,
        },
      ]
    : defaultOgImage(baseUrl)

  const { cheapestPrice } = getProductPrice({ product })
  const productDescription =
    stripHtml(product?.description, 140) ||
    `${product?.title} — buy online in Bangladesh with Cash on Delivery.`

  return {
    title: product?.title,
    description: cheapestPrice
      ? `${productDescription} Price: ${cheapestPrice.calculated_price} at ${process.env.NEXT_PUBLIC_SITE_NAME}.`
      : productDescription,
    robots: "index, follow",
    metadataBase: new URL(baseUrl),
    alternates: {
      canonical,
      languages,
    },

    openGraph: {
      title: product?.title,
      description: productDescription,
      url: canonical,
      siteName: process.env.NEXT_PUBLIC_SITE_NAME,
      images,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: product?.title,
      description: productDescription,
      images: images.map((image) => image.url),
    },
  }
}

export const generateCategoryMetadata = async (
  category: HttpTypes.StoreProductCategory
) => {
  const headersList = await headers()
  const host = headersList.get("host")
  const protocol = headersList.get("x-forwarded-proto") || "https"
  const origin = `${protocol}://${host}`
  const siteName = process.env.NEXT_PUBLIC_SITE_NAME || "FashionPy"
  const description =
    stripHtml(category.description, 140) ||
    `${category.name} — buy online in Bangladesh with Cash on Delivery at ${siteName}.`
  const mediaImages = (category as { media_images?: { url: string; is_thumbnail?: boolean }[] })
    .media_images
  const ogImage =
    mediaImages?.find((image) => image.is_thumbnail)?.url ??
    mediaImages?.[0]?.url ??
    `${origin}/images/placeholder.svg`

  return {
    robots: "index, follow",
    metadataBase: new URL(origin),
    alternates: {
      canonical: `${origin}/categories/${category.handle}`
    },
    title: `${category.name} Category`,
    description,

    openGraph: {
      title: category.name,
      description,
      url: `${origin}/categories/${category.handle}`,
      siteName,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: category.name,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: category.name,
      description,
      images: [ogImage],
    },
  }
}
