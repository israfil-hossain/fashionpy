import { HttpTypes } from '@medusajs/types';

import { ProductArcClient } from '@/components/organisms/ProductArc/ProductArcClient';
import {
  MAX_PRODUCT_ARC_ITEMS,
  resolveProductArcCategories
} from '@/const/product-arc';
import { listAllCategories } from '@/lib/data/categories';
import { listOffers } from '@/lib/data/offers';
import { listProducts } from '@/lib/data/products';
import { getBuyboxWinner, rankOffers, type StoreOffer } from '@/lib/helpers/buybox';
import { getProductPrice } from '@/lib/helpers/get-product-price';
import { convertToLocale } from '@/lib/helpers/money';
import type { ProductArcItem, ProductArcKind } from '@/types/product-arc';

type ArcPrice = Pick<ProductArcItem, 'price' | 'originalPrice'>;

const resolveOfferPrice = async (
  productId: string,
  countryCode: string
): Promise<ArcPrice> => {
  const { offers } = await listOffers({ productId, countryCode, limit: 50 });
  const calculated = getBuyboxWinner(rankOffers(offers as StoreOffer[]))?.calculated_price;
  const amount = calculated?.calculated_amount;

  if (amount == null) {
    return {};
  }

  const currencyCode = calculated?.currency_code || 'bdt';
  const originalAmount = calculated?.original_amount;

  return {
    price: convertToLocale({ amount, currency_code: currencyCode }),
    originalPrice:
      originalAmount != null && originalAmount !== amount
        ? convertToLocale({ amount: originalAmount, currency_code: currencyCode })
        : undefined
  };
};

const toArcItem = (
  product: HttpTypes.StoreProduct,
  offerPrice?: ArcPrice
): ProductArcItem | null => {
  const metadata = (product.metadata ?? {}) as Record<string, unknown>;
  const arcImage =
    typeof metadata.arc_image_url === 'string' && metadata.arc_image_url.trim()
      ? metadata.arc_image_url.trim()
      : null;
  const thumbnail = arcImage ?? product.thumbnail ?? product.images?.[0]?.url ?? null;
  if (!thumbnail) return null;

  const { cheapestPrice } = getProductPrice({ product });

  return {
    id: product.id,
    handle: product.handle ?? '',
    title: product.title,
    thumbnail,
    variants: (product.variants ?? []).map(variant => ({
      id: variant.id,
      title: variant.title,
      options: (variant.options ?? []).map(option => ({
        value: option.value,
        option: { title: option.option?.title }
      }))
    })),
    price: offerPrice?.price ?? cheapestPrice?.calculated_price,
    originalPrice: offerPrice
      ? offerPrice.originalPrice
      : cheapestPrice && cheapestPrice.calculated_price !== cheapestPrice.original_price
        ? cheapestPrice.original_price
        : undefined
  };
};

/**
 * Server data for one arc kind. Scoped to a single category id on category
 * pages, or to every admin-flagged (or legacy-matched) category on the home
 * page. Renders nothing when there are no products to show.
 */
export const ProductArc = async ({
  kind,
  locale = process.env.NEXT_PUBLIC_DEFAULT_REGION || 'bd',
  categoryId
}: {
  kind: ProductArcKind;
  locale?: string;
  categoryId?: string;
}) => {
  try {
    const categories = categoryId
      ? undefined
      : resolveProductArcCategories(await listAllCategories(), kind);
    const categoryIds = categoryId ? [categoryId] : categories?.map(category => category.id) ?? [];

    if (!categoryIds.length) {
      return null;
    }

    const seen = new Set<string>();
    const items: ProductArcItem[] = [];

    for (const id of categoryIds) {
      if (items.length >= MAX_PRODUCT_ARC_ITEMS) break;
      try {
        const {
          response: { products }
        } = await listProducts({
          countryCode: locale,
          category_id: id,
          queryParams: {
            limit: MAX_PRODUCT_ARC_ITEMS,
            order: '-created_at',
            fields:
              'id,title,handle,thumbnail,metadata,*images,*variants,variants.options.value,variants.options.option.title,variants.calculated_price'
          }
        });

        for (const product of products) {
          if (seen.has(product.id) || items.length >= MAX_PRODUCT_ARC_ITEMS) continue;
          seen.add(product.id);

          const hasVariantPrice = product.variants?.some(variant => !!variant.calculated_price);
          const offerPrice = hasVariantPrice ? undefined : await resolveOfferPrice(product.id, locale);
          const item = toArcItem(product, offerPrice);
          if (item) items.push(item);
        }
      } catch {
        // One failing category must not take the whole section down.
      }
    }

    if (!items.length) {
      return null;
    }

    return <ProductArcClient kind={kind} items={items} locale={locale} />;
  } catch {
    return null;
  }
};
