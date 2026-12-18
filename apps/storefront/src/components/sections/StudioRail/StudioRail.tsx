import { HttpTypes } from '@medusajs/types';

import { StudioRailClient } from '@/components/organisms/StudioRail/StudioRailClient';
import { resolveStudioRailCategories } from '@/const/studio-rail';
import { listAllCategories } from '@/lib/data/categories';
import { listOffers } from '@/lib/data/offers';
import { listProducts } from '@/lib/data/products';
import { getBuyboxWinner, rankOffers, type StoreOffer } from '@/lib/helpers/buybox';
import { getProductPrice } from '@/lib/helpers/get-product-price';
import { convertToLocale } from '@/lib/helpers/money';
import type { StudioRailBox, StudioRailGroup, StudioRailItem } from '@/types/studio-rail';

type StudioRailMetadata = {
  show_in_studio_rail?: unknown;
  studio_rail_thumbnail?: unknown;
  studio_rail_front_image?: unknown;
  studio_rail_back_image?: unknown;
  studio_rail_boxes?: unknown;
  studio_rail_cutouts?: unknown;
};

type RailBoxMap = Record<string, StudioRailBox>;

const RAIL_PAGE_SIZE = 24;
const MAX_RAIL_ITEMS = 48;

const isEnabled = (value: unknown) => value === true || value === 'true';

const metadataUrl = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

const readBox = (value: unknown): StudioRailBox | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const box = value as Record<string, unknown>;
  const numbers = [box.x, box.y, box.w, box.h, box.ar].map(Number);
  if (numbers.some(number => !Number.isFinite(number))) return undefined;
  const [x, y, w, h, ar] = numbers;
  if (w <= 0 || h <= 0 || ar <= 0 || x < 0 || y < 0) return undefined;
  return { x, y, w, h, ar };
};

const readBoxes = (value: unknown): RailBoxMap => {
  if (!value || typeof value !== 'object') return {};
  const boxes: RailBoxMap = {};
  for (const [url, box] of Object.entries(value as Record<string, unknown>)) {
    const read = readBox(box);
    if (read) boxes[url] = read;
  }
  return boxes;
};

const readCutouts = (value: unknown): Record<string, string> => {
  if (!value || typeof value !== 'object') return {};
  const cutouts: Record<string, string> = {};
  for (const [url, cutout] of Object.entries(value as Record<string, unknown>)) {
    if (typeof cutout === 'string' && cutout.trim()) cutouts[url] = cutout.trim();
  }
  return cutouts;
};

const distinctImages = (product: HttpTypes.StoreProduct): string[] => {
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const image of product.images ?? []) {
    if (image.url && !seen.has(image.url)) {
      seen.add(image.url);
      urls.push(image.url);
    }
  }

  if (product.thumbnail && !seen.has(product.thumbnail)) {
    urls.push(product.thumbnail);
  }

  return urls;
};

type RailPrice = Pick<StudioRailItem, 'price' | 'originalPrice'>;

const resolveOfferPrice = async (
  productId: string,
  countryCode: string
): Promise<RailPrice> => {
  const { offers } = await listOffers({ productId, countryCode, limit: 50 });
  const calculated = getBuyboxWinner(rankOffers(offers as StoreOffer[]))?.calculated_price;
  const amount = calculated?.calculated_amount ?? calculated?.calculated_amount_without_tax;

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

const toRailItem = (
  product: HttpTypes.StoreProduct,
  offerPrice?: RailPrice
): StudioRailItem | null => {
  const metadata = (product.metadata ?? {}) as StudioRailMetadata;
  if (!isEnabled(metadata.show_in_studio_rail)) return null;

  const { cheapestPrice } = getProductPrice({ product });
  const gallery = distinctImages(product);
  const dedicatedThumbnail = metadataUrl(metadata.studio_rail_thumbnail);
  const dedicatedFront = metadataUrl(metadata.studio_rail_front_image);
  const boxes = readBoxes(metadata.studio_rail_boxes);
  const cutouts = readCutouts(metadata.studio_rail_cutouts);
  const thumbnail = dedicatedThumbnail ?? product.thumbnail;
  if (!thumbnail) return null;

  // The dedicated metadata images win when present. Otherwise the gallery
  // supplies the views: anything that is not the hanging shot becomes the
  // front, the next distinct shot becomes the back. Products with fewer
  // images simply reuse the thumbnail so the rail/quick view stay complete.
  const frontImage =
    dedicatedFront ??
    gallery.find(url => url !== thumbnail && url !== product.thumbnail) ??
    thumbnail;
  const backImage =
    metadataUrl(metadata.studio_rail_back_image) ??
    gallery.find(
      url => url !== thumbnail && url !== product.thumbnail && url !== frontImage
    ) ??
    gallery.find(url => url !== frontImage) ??
    null;

  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    thumbnail,
    thumbnailBox: boxes[thumbnail],
    thumbnailCutout: cutouts[thumbnail],
    frontImage,
    frontBox: frontImage ? boxes[frontImage] : undefined,
    frontCutout: frontImage ? cutouts[frontImage] : undefined,
    backImage,
    backCutout: backImage ? cutouts[backImage] : undefined,
    variants: (product.variants ?? []).map(variant => ({
      id: variant.id,
      title: variant.title,
      options: (variant.options ?? []).map(option => ({
        value: option.value,
        option: { title: option.option?.title }
      }))
    })),
    price: offerPrice?.price ?? cheapestPrice?.calculated_price,
    originalPrice:
      offerPrice?.originalPrice ??
      (cheapestPrice?.original_price != null &&
      cheapestPrice.calculated_price !== cheapestPrice.original_price
        ? cheapestPrice.original_price
        : undefined)
  };
};

export const StudioRail = async ({
  locale = process.env.NEXT_PUBLIC_DEFAULT_REGION || 'bd',
  activeKey
}: {
  locale?: string;
  activeKey?: string;
}) => {
  try {
    const categories = await listAllCategories();
    const resolved = resolveStudioRailCategories(categories);

    if (!resolved.length) {
      return null;
    }

    const groups = (
      await Promise.all(
        resolved.map(async ({ tab, category }) => {
          try {
            // Page through the whole category (newest first) collecting every
            // product flagged for the rail — fetching a single newest page
            // hid older flagged products behind newer unflagged ones. The
            // flag/thumbnail filter runs before any offer-price resolution so
            // ineligible products cost no extra queries.
            const eligible: HttpTypes.StoreProduct[] = [];
            const seen = new Set<string>();

            for (let page = 1; ; page++) {
              const { response, nextPage } = await listProducts({
                pageParam: page,
                countryCode: locale,
                category_id: category.id,
                queryParams: {
                  limit: RAIL_PAGE_SIZE,
                  order: '-created_at',
                  fields:
                    'id,title,handle,thumbnail,metadata,*images,*variants,variants.options.value,variants.options.option.title,variants.calculated_price'
                }
              });

              const { products } = response;
              if (!products.length) break;

              for (const product of products) {
                if (seen.has(product.id)) continue;
                seen.add(product.id);

                const metadata = (product.metadata ?? {}) as StudioRailMetadata;
                const thumbnail =
                  metadataUrl(metadata.studio_rail_thumbnail) ?? product.thumbnail;
                if (isEnabled(metadata.show_in_studio_rail) && thumbnail) {
                  eligible.push(product);
                }
              }

              if (eligible.length >= MAX_RAIL_ITEMS || !nextPage) break;
            }

            const items = (
              await Promise.all(
                eligible.slice(0, MAX_RAIL_ITEMS).map(async product => {
                  const { cheapestPrice } = getProductPrice({ product });
                  const offerPrice = cheapestPrice?.calculated_price
                    ? undefined
                    : await resolveOfferPrice(product.id, locale);
                  return toRailItem(product, offerPrice);
                })
              )
            ).filter((item): item is StudioRailItem => Boolean(item));

            return items.length ? { key: tab.key, label: tab.label, items } : null;
          } catch {
            return null;
          }
        })
      )
    ).filter((group): group is StudioRailGroup => Boolean(group));

    if (!groups.length) {
      return null;
    }

    return (
      <StudioRailClient
        groups={groups}
        activeKey={activeKey}
        locale={locale}
      />
    );
  } catch {
    return null;
  }
};
