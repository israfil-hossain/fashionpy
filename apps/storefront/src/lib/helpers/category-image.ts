import type { CategoryMediaImage, CategoryWithMedia } from '@/lib/helpers/category-tree';

export const CATEGORY_STATIC_IMAGE_PREFIX = '/images/categories/';
export const CATEGORY_IMAGE_FALLBACK = '/images/placeholder.svg';

const STATIC_CATEGORY_HANDLES = new Set([
  'accessories',
  'boots',
  'sandals',
  'shirt',
  'sneakers',
  'sport'
]);

/** Static file shipped with the storefront, used when a category has no media. */
export const getStaticCategoryImage = (handle: string): string =>
  STATIC_CATEGORY_HANDLES.has(handle)
    ? `${CATEGORY_STATIC_IMAGE_PREFIX}${handle}.png`
    : CATEGORY_IMAGE_FALLBACK;

/** True for a real static category file (anything not under the prefix is remote). */
export const isKnownStaticCategoryImage = (src: string): boolean => {
  if (!src.startsWith(CATEGORY_STATIC_IMAGE_PREFIX)) return true;
  const handle = src
    .slice(CATEGORY_STATIC_IMAGE_PREFIX.length)
    .replace(/\.[^.]+$/, '');
  return STATIC_CATEGORY_HANDLES.has(handle);
};

const byRank = (a: CategoryMediaImage, b: CategoryMediaImage) =>
  (a.rank ?? 0) - (b.rank ?? 0);

const firstMatch = (
  images: CategoryMediaImage[],
  predicate: (image: CategoryMediaImage) => boolean
): string | null =>
  images.filter(predicate).sort(byRank)[0]?.url ?? null;

/**
 * Image for a category card: admin thumbnail first, then banner, then any
 * non-icon media, then the icon. Falls back to the static file shipped with
 * the storefront, which the `CategoryImage` component swaps for a placeholder
 * when the file does not exist.
 */
export const getCategoryImage = (category: CategoryWithMedia): string => {
  const images = (category.media_images ?? []).filter((image) => image.url);

  return (
    firstMatch(images, (image) => !!image.is_thumbnail) ??
    firstMatch(images, (image) => !!image.is_banner) ??
    firstMatch(images, (image) => image.type !== 'icon') ??
    firstMatch(images, () => true) ??
    getStaticCategoryImage(category.handle)
  );
};

/**
 * Image for the circular category strip: the admin icon is the intended
 * "near the label" asset, so it wins here over the gallery images.
 */
export const getCategoryAvatarImage = (category: CategoryWithMedia): string => {
  const images = (category.media_images ?? []).filter((image) => image.url);

  return (
    firstMatch(images, (image) => image.type === 'icon') ??
    firstMatch(images, (image) => !!image.is_thumbnail) ??
    firstMatch(images, (image) => !!image.is_banner) ??
    firstMatch(images, () => true) ??
    getStaticCategoryImage(category.handle)
  );
};
