import { ProductListingSkeleton } from "@/components/organisms/ProductListingSkeleton/ProductListingSkeleton"
import {
  getCategoryByHandle,
  collectCategorySubtreeIds,
  listAllCategories,
} from "@/lib/data/categories"
import { getStudioRailKey } from "@/const/studio-rail"
import { getProductArcCategory } from "@/const/product-arc"
import { StudioRail } from "@/components/sections/StudioRail/StudioRail"
import { ShoeArc } from "@/components/sections/ShoeArc/ShoeArc"
import { WatchArc } from "@/components/sections/WatchArc/WatchArc"
import { Suspense } from "react"

import type { Metadata } from "next"
import { getBaseUrl } from "@/lib/helpers/base-url"
import { Breadcrumbs } from '@/components/atoms/Breadcrumbs/Breadcrumbs';
import { SearchProductsListing } from '@/components/sections/ProductListing/SearchProductsListing';
import { notFound } from "next/navigation"
import { listRegions } from "@/lib/data/regions"
import { searchProducts } from "@/lib/data/products"
import { PRODUCT_LIMIT } from "@/const"
import {
  buildHreflangAlternates,
  getStorefrontLocales,
} from "@/lib/helpers/hreflang"
import { defaultOgImage } from "@/lib/helpers/og-image"
import { stripHtml } from "@/lib/helpers/structured-data"
import { FaqSection } from "@/components/sections/FaqSection/FaqSection"
import { DEFAULT_DELIVERY_PRICING } from "@mercurjs/types"


export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string; locale: string }>
}): Promise<Metadata> {
  const { category: categoryHandle, locale } = await params
  const baseUrl = getBaseUrl()

  const cat = await getCategoryByHandle(categoryHandle)
  if (!cat) {
    return {}
  }

  let locales: string[] = []
  try {
    locales = getStorefrontLocales(await listRegions())
  } catch {
    locales = [locale]
  }

  const { canonical, languages } = buildHreflangAlternates({
    baseUrl,
    path: `/categories/${categoryHandle}`,
    locale,
    locales,
  })

  const title = `${cat.name} Category`
  const description =
    stripHtml(cat.description, 140) ||
    `${cat.name} — buy online in Bangladesh with Cash on Delivery at ${
      process.env.NEXT_PUBLIC_SITE_NAME || "Storefront"
    }.`

  return {
    title,
    description,
    alternates: {
      canonical,
      languages,
    },
    robots: { index: true, follow: true },
    openGraph: {
      title: `${title} | ${process.env.NEXT_PUBLIC_SITE_NAME || "Storefront"}`,
      description,
      url: canonical,
      siteName: process.env.NEXT_PUBLIC_SITE_NAME || "Storefront",
      type: "website",
      images: defaultOgImage(baseUrl),
    },
  }
}

export default function CategoryPage({
  params,
  searchParams,
}: PageProps<"/[locale]/categories/[category]">) {
  return (
    <main className="container">
      <Suspense
        fallback={
          <div aria-busy="true" data-testid="category-page-loading">
            <ProductListingSkeleton />
          </div>
        }
      >
        <Category params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

async function Category({
  params,
  searchParams,
}: Pick<PageProps<"/[locale]/categories/[category]">, "params" | "searchParams">) {
  const { category: categoryHandle, locale } = await params

  const category = await getCategoryByHandle(categoryHandle)

  if (!category) {
    return notFound()
  }

  // Include the whole category subtree so a parent department page lists every
  // product in its sub-categories, not just products attached to the parent.
  const categoryIds = await collectCategorySubtreeIds(category)

  // Categories configured for the Studio Rail (incl. descendants) get the
  // showcase above the listing; everything else renders nothing.
  let studioRailKey: string | null = null
  let productArc: { kind: "shoes" | "watch"; categoryId: string } | null = null
  try {
    const allCategories = await listAllCategories()
    studioRailKey = getStudioRailKey(category, allCategories)
    const arc = getProductArcCategory(category, allCategories)
    if (arc) {
      productArc = { kind: arc.kind, categoryId: arc.category.id }
    }
  } catch {
    studioRailKey = null
    productArc = null
  }

  const breadcrumbsItems = [
    {
      path: categoryHandle,
      label: category.name,
    },
  ]

  const baseUrl = getBaseUrl()
  const { products: jsonLdProducts } = await searchProducts({
    countryCode: locale,
    category_id: categoryIds,
    limit: PRODUCT_LIMIT,
  })

  const itemList = jsonLdProducts.slice(0, 8).map((p, idx) => ({
    "@type": "ListItem",
    position: idx + 1,
    url: `${baseUrl}/${locale}/products/${p.handle}`,
    name: p.title,
  }))

  return (
    <>
      <script
        id="ld-breadcrumbs-category"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              {
                "@type": "ListItem",
                position: 1,
                name: category.name,
                item: `${baseUrl}/${locale}/categories/${categoryHandle}`,
              },
            ],
          }),
        }}
      />
      <script
        id="ld-itemlist-category"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ItemList",
            itemListElement: itemList,
          }),
        }}
      />
      <div className="hidden md:block mb-2">
        <Breadcrumbs items={breadcrumbsItems} />
      </div>

      <h1 className="heading-xl uppercase">{category.name}</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-secondary">
        {stripHtml(category.description, 300) ||
          `Buy ${category.name.toLowerCase()} online in Bangladesh at ${
            process.env.NEXT_PUBLIC_SITE_NAME || "FashionPy"
          }. Cash on Delivery is available nationwide — delivery inside Dhaka ৳${
            DEFAULT_DELIVERY_PRICING.dhaka_base
          }, outside Dhaka ৳${DEFAULT_DELIVERY_PRICING.outside_dhaka_base}.`}
      </p>

      {studioRailKey && (
        <div className="my-6">
          <StudioRail locale={locale} activeKey={studioRailKey} />
        </div>
      )}

      {productArc?.kind === "shoes" && (
        <ShoeArc locale={locale} categoryId={productArc.categoryId} />
      )}
      {productArc?.kind === "watch" && (
        <WatchArc locale={locale} categoryId={productArc.categoryId} />
      )}

      <SearchProductsListing
        category_id={categoryIds}
        locale={locale}
        searchParams={searchParams}
        showCategories
        activeCategoryHandle={categoryHandle}
      />
      <FaqSection idPrefix="category-faq" />
    </>
  )
}
