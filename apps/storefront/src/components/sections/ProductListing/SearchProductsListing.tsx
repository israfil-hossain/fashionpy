import { Suspense } from "react"

import ProductListingNoResultsView from "@/components/molecules/ProductListingNoResultsView/ProductListingNoResultsView"
import ProductListingProductsView from "@/components/molecules/ProductListingProductsView/ProductListingProductsView"
import { ProductListingActiveFilters } from "@/components/organisms/ProductListingActiveFilters/ProductListingActiveFilters"
import { ProductSearchSidebar } from "@/components/organisms/ProductSearchSidebar/ProductSearchSidebar"
import { ProductsPagination } from "@/components/organisms/ProductsPagination/ProductsPagination"
import { PRODUCT_LIMIT } from "@/const"
import { getSearchFacets, searchProducts } from "@/lib/data/products"
import { findCategoryTrail } from "@/lib/helpers/category-tree"
import { listCategoryTree } from "@/lib/data/categories"
import type { SortOptions } from "@/types/product"

import { ListingResultsBoundary } from "./ListingResultsBoundary"
import { InfiniteProductListing } from "./InfiniteProductListing"
import { ViewItemTracker } from "@/components/atoms/ViewItemTracker/ViewItemTracker"
import { buildAnalyticsItem } from "@/lib/analytics/track"
import { getProductPrice } from "@/lib/helpers/get-product-price"

export type ListingSearchParams = Promise<Record<string, string | string[] | undefined>>

// URL params that drive the listing itself rather than attribute filters.
const RESERVED_PARAMS = new Set(["query", "page", "sortBy", "min_price", "max_price"])

const firstValue = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value

export const SearchProductsListing = ({
  category_id,
  collection_id,
  seller_id,
  locale,
  searchParams,
  showCategories = false,
  activeCategoryHandle,
}: {
  category_id?: string | string[]
  collection_id?: string
  seller_id?: string
  locale: string
  searchParams: ListingSearchParams
  showCategories?: boolean
  activeCategoryHandle?: string
}) => (
  <div className="min-h-[70vh]" data-testid="product-listing-container">
    <div className="hidden md:block min-h-6">
      <Suspense fallback={null}>
        <ProductListingActiveFilters />
      </Suspense>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      <aside className="md:col-span-1">
        <Suspense fallback={null}>
          <ListingFacets
            showCategories={showCategories}
            activeCategoryHandle={activeCategoryHandle}
          />
        </Suspense>
      </aside>
      <div className="md:col-span-3 w-full flex flex-col">
        <Suspense fallback={<ListingResultsSkeleton />}>
          <ListingResultsBoundary fallback={<ListingResultsSkeleton />}>
            <ListingResults
              category_id={category_id}
              collection_id={collection_id}
              seller_id={seller_id}
              locale={locale}
              searchParams={searchParams}
            />
          </ListingResultsBoundary>
        </Suspense>
      </div>
    </div>
  </div>
)

const ListingFacets = async ({
  showCategories = false,
  activeCategoryHandle,
}: {
  showCategories?: boolean
  activeCategoryHandle?: string
}) => {
  const facetsPromise = getSearchFacets()

  if (!showCategories) {
    return <ProductSearchSidebar facets={await facetsPromise} />
  }

  const [facets, tree] = await Promise.all([facetsPromise, listCategoryTree()])
  const activeTrail = activeCategoryHandle
    ? findCategoryTrail(activeCategoryHandle, tree)
    : []

  return (
    <ProductSearchSidebar
      facets={facets}
      categoryTree={tree}
      activeCategoryHandle={activeCategoryHandle}
      activeCategoryTrail={activeTrail}
    />
  )
}

const ListingResults = async ({
  category_id,
  collection_id,
  seller_id,
  locale,
  searchParams,
}: {
  category_id?: string | string[]
  collection_id?: string
  seller_id?: string
  locale: string
  searchParams: ListingSearchParams
}) => {
  const params = await searchParams

  const attributes: Record<string, string[]> = {}
  for (const [key, raw] of Object.entries(params)) {
    const value = firstValue(raw)
    if (RESERVED_PARAMS.has(key) || !value) continue
    attributes[key] = value.split(",").filter(Boolean)
  }

  const sortBy = (firstValue(params.sortBy) as SortOptions | undefined) || undefined

  // Price sorts only reorder within a fetched page (see `searchProducts`), so
  // they keep URL pagination; every other sort server-orders globally and can
  // safely append pages client-side, always starting from page 1 here.
  const isPriceSort = sortBy === "price_asc" || sortBy === "price_desc"

  const page = isPriceSort
    ? Math.max(Number(firstValue(params.page)) || 1, 1)
    : 1

  const { products, count, nextPage } = await searchProducts({
    query: firstValue(params.query) || undefined,
    countryCode: locale,
    category_id,
    collection_id,
    seller_id,
    attributes,
    page,
    limit: PRODUCT_LIMIT,
    sortBy,
  })

  const pages = Math.ceil(count / PRODUCT_LIMIT) || 1

  const searchQuery = firstValue(params.query) || undefined
  const listId = [
    category_id ? `category:${category_id}` : "",
    collection_id ? `collection:${collection_id}` : "",
    seller_id ? `seller:${seller_id}` : "",
    searchQuery ? `search:${searchQuery}` : ""
  ]
    .filter(Boolean)
    .join("|")

  return (
    <>
      <ViewItemTracker
        event="view_item_list"
        dedupeKey={`list-${locale}-${listId}-p${page}`}
        params={{
          item_list_id: listId || "listing",
          item_list_name: searchQuery ? "Search results" : "Product listing",
          items: products.map((product, index) =>
            buildAnalyticsItem({
              id: product.id,
              name: product.title,
              price: getProductPrice({ product }).cheapestPrice
                ?.calculated_price_number,
              category: product.categories?.[0]?.name,
              index,
              listId: listId || "listing"
            })
          )
        }}
      />
      {searchQuery ? (
        <ViewItemTracker
          event="search"
          dedupeKey={`search-${locale}-${searchQuery}-p${page}`}
          params={{ search_term: searchQuery }}
        />
      ) : null}
      <div className="my-4 label-md" data-testid="product-listing-count">{`${count} listings`}</div>
      {products.length ? (
        isPriceSort ? (
          <>
            <ProductListingProductsView products={products} />
            <div className="mt-auto">
              <ProductsPagination pages={pages} />
            </div>
          </>
        ) : (
          <InfiniteProductListing
            key={JSON.stringify({
              searchQuery,
              locale,
              category_id,
              collection_id,
              seller_id,
              attributes,
              sortBy,
            })}
            initialProducts={products}
            count={count}
            initialNextPage={nextPage}
            limit={PRODUCT_LIMIT}
            params={{
              query: searchQuery,
              countryCode: locale,
              category_id,
              collection_id,
              seller_id,
              attributes,
              sortBy,
            }}
            analyticsListId={listId || "listing"}
            analyticsListName={searchQuery ? "Search results" : "Product listing"}
          />
        )
      ) : (
        <ProductListingNoResultsView />
      )}
    </>
  )
}

const ListingResultsSkeleton = () => (
  <div aria-busy="true" data-testid="product-listing-results-skeleton">
    <div className="my-4 h-5 w-24 animate-pulse rounded-sm bg-secondary" />
    <ul className="flex flex-wrap gap-4">
      {Array.from({ length: 8 }, (_, index) => (
        <li
          key={index}
          className="h-[420px] w-full min-w-[250px] animate-pulse rounded-sm bg-secondary lg:w-[calc(25%-1rem)]"
        />
      ))}
    </ul>
  </div>
)
