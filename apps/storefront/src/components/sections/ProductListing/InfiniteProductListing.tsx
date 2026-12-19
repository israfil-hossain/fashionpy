'use client';

import { HttpTypes } from '@medusajs/types';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/atoms/Button/Button';
import ProductListingProductsView from '@/components/molecules/ProductListingProductsView/ProductListingProductsView';
import { buildAnalyticsItem, trackEvent } from '@/lib/analytics/track';
import { searchProducts } from '@/lib/data/products';
import { getProductPrice } from '@/lib/helpers/get-product-price';
import type { SortOptions } from '@/types/product';

export type InfiniteListingParams = {
  query?: string;
  countryCode: string;
  category_id?: string | string[];
  collection_id?: string;
  seller_id?: string;
  attributes: Record<string, string[]>;
  sortBy?: SortOptions;
};

type InfiniteProductListingProps = {
  initialProducts: HttpTypes.StoreProduct[];
  count: number;
  initialNextPage: number | null;
  limit: number;
  params: InfiniteListingParams;
  analyticsListId: string;
  analyticsListName: string;
};

/**
 * Client wrapper around the server-rendered first page. Appends further pages
 * via the `searchProducts` server action when the sentinel scrolls into view
 * (with a manual "Load more" fallback). Remounted by the server parent (via
 * `key`) whenever the listing params change, so state always starts at page 1.
 */
export const InfiniteProductListing = ({
  initialProducts,
  count,
  initialNextPage,
  limit,
  params,
  analyticsListId,
  analyticsListName,
}: InfiniteProductListingProps) => {
  const [products, setProducts] = useState(initialProducts);
  const [nextPage, setNextPage] = useState(initialNextPage);
  const [totalCount, setTotalCount] = useState(count);
  const [isFetchingNextPage, setIsFetchingNextPage] = useState(false);
  const [hasError, setHasError] = useState(false);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);
  const loadedCountRef = useRef(initialProducts.length);

  const hasNextPage = nextPage !== null && products.length < totalCount;

  // Legacy `?page=` links/bookmarks no longer drive the listing; strip the
  // param once so shared URLs stay clean without a navigation.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('page')) {
      url.searchParams.delete('page');
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  const trackBatch = useCallback(
    (batch: HttpTypes.StoreProduct[], page: number, startIndex: number) => {
      if (!batch.length) return;

      const dedupeKey = `fashionpy-tracked-list-${params.countryCode}-${analyticsListId}-p${page}`;
      try {
        if (window.sessionStorage.getItem(dedupeKey)) return;
        window.sessionStorage.setItem(dedupeKey, '1');
      } catch {
        // sessionStorage unavailable — the in-flight guard still prevents refires
      }

      trackEvent('view_item_list', {
        item_list_id: analyticsListId || 'listing',
        item_list_name: analyticsListName,
        items: batch.map((product, index) =>
          buildAnalyticsItem({
            id: product.id,
            name: product.title,
            price: getProductPrice({ product }).cheapestPrice
              ?.calculated_price_number,
            category: product.categories?.[0]?.name,
            index: startIndex + index,
            listId: analyticsListId || 'listing',
          })
        ),
      });
    },
    [analyticsListId, analyticsListName, params.countryCode]
  );

  const loadNextPage = useCallback(async () => {
    if (inFlightRef.current || nextPage === null) return;

    const page = nextPage;
    inFlightRef.current = true;
    setIsFetchingNextPage(true);
    setHasError(false);

    try {
      const {
        products: batch,
        count: batchCount,
        nextPage: batchNextPage,
      } = await searchProducts({ ...params, page, limit });

      // `searchProducts` swallows SDK errors into an empty result; treat an
      // empty batch while more items are expected as a failed fetch so the
      // user can retry instead of the list silently ending.
      if (!batch.length && batchNextPage === null && totalCount > 0) {
        setHasError(true);
        return;
      }

      setTotalCount(batchCount);
      setNextPage(batchNextPage);

      if (batch.length) {
        const startIndex = loadedCountRef.current;
        setProducts(prev => {
          const seen = new Set(prev.map(p => p.id));
          const fresh = batch.filter(p => !seen.has(p.id));
          loadedCountRef.current = prev.length + fresh.length;
          return fresh.length ? [...prev, ...fresh] : prev;
        });
        trackBatch(batch, page, startIndex);
      }
    } catch {
      setHasError(true);
    } finally {
      inFlightRef.current = false;
      setIsFetchingNextPage(false);
    }
  }, [limit, nextPage, params, totalCount, trackBatch]);

  // Scroll-position check instead of IntersectionObserver: an instant
  // jump-scroll can move the sentinel from below the viewport to above
  // it without an intersection change, so IO never fires. Checking the
  // rect on scroll (rAF-throttled) covers jumps, flings, and short pages
  // (the effect re-runs after each append and loads again if still near).
  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage || hasError) return;

    let raf = 0;
    const check = () => {
      raf = 0;
      const sentinel = sentinelRef.current;
      if (!sentinel) return;
      if (sentinel.getBoundingClientRect().top < window.innerHeight + 600) {
        void loadNextPage();
      }
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(check);
    };

    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [hasNextPage, isFetchingNextPage, hasError, loadNextPage]);

  return (
    <div data-testid="product-listing-infinite">
      <ProductListingProductsView products={products} />

      {isFetchingNextPage && (
        <div aria-live="polite" data-testid="product-listing-loading-more">
          <ul aria-busy="true" className="flex flex-wrap gap-4 pt-4">
            {Array.from({ length: 4 }, (_, index) => (
              <li
                key={index}
                className="h-[420px] w-full min-w-[250px] animate-pulse rounded-sm bg-secondary lg:w-[calc(25%-1rem)]"
              />
            ))}
          </ul>
        </div>
      )}

      {hasError && (
        <p
          className="mt-6 text-center text-error"
          role="alert"
          data-testid="product-listing-load-error"
        >
          Couldn&apos;t load more products. Please try again.
        </p>
      )}

      {hasNextPage ? (
        <div className="mt-6 flex justify-center" ref={sentinelRef}>
          <Button
            variant="tonal"
            size="large"
            loading={isFetchingNextPage}
            disabled={isFetchingNextPage}
            onClick={() => void loadNextPage()}
            data-testid="product-listing-load-more"
          >
            {hasError ? 'Retry' : 'Load more products'}
          </Button>
        </div>
      ) : (
        products.length > 0 && (
          <p
            className="mt-6 text-center text-tertiary"
            data-testid="product-listing-end"
          >
            You&apos;ve viewed all {totalCount} products
          </p>
        )
      )}
    </div>
  );
};
