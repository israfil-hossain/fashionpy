import type { ProductArcKind } from '@/types/product-arc';

export type ProductArcCategoryNode = {
  id: string;
  handle: string;
  name: string;
  parent_category_id?: string | null;
  rank?: number | null;
  is_active?: boolean;
  metadata?: Record<string, unknown> | null;
};

export const PRODUCT_ARC_CATEGORY_KEYS: Record<ProductArcKind, string> = {
  shoes: 'show_in_shoes_arc',
  watch: 'show_in_watch_arc'
};

export const PRODUCT_ARC_LEGACY_MATCHES: Record<ProductArcKind, string[]> = {
  shoes: ['shoes', 'shoe', 'sneakers', 'sneaker', 'footwear'],
  watch: ['watch', 'watches', 'timepiece', 'timepieces']
};

export const MAX_PRODUCT_ARC_ITEMS = 12;

const normalizeTokens = (value?: string | null): string[] =>
  (value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

const tokensOf = (category: { handle?: string | null; name?: string | null }) =>
  new Set([...normalizeTokens(category.handle), ...normalizeTokens(category.name)]);

const readFlag = (value: unknown): boolean => value === true || value === 'true';

const hasExplicitFlag = (
  category: ProductArcCategoryNode,
  kind: ProductArcKind
): boolean => {
  const metadata = category.metadata;
  return Boolean(
    metadata && PRODUCT_ARC_CATEGORY_KEYS[kind] in metadata && metadata[PRODUCT_ARC_CATEGORY_KEYS[kind]] != null && metadata[PRODUCT_ARC_CATEGORY_KEYS[kind]] !== ''
  );
};

export const isProductArcCategory = (
  category: ProductArcCategoryNode | null | undefined,
  kind: ProductArcKind
): boolean => {
  if (!category) return false;
  // An explicit admin flag (on or off) always wins, so a legacy-matched
  // category such as `shoes` can still be deactivated from the admin panel.
  if (hasExplicitFlag(category, kind)) {
    return readFlag(category.metadata?.[PRODUCT_ARC_CATEGORY_KEYS[kind]]);
  }
  const tokens = tokensOf(category);
  return PRODUCT_ARC_LEGACY_MATCHES[kind].some(matcher => tokens.has(matcher));
};

export const resolveProductArcCategories = (
  categories: ProductArcCategoryNode[],
  kind: ProductArcKind
): ProductArcCategoryNode[] =>
  categories
    .filter(category => category.is_active !== false && isProductArcCategory(category, kind))
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0) || a.name.localeCompare(b.name));

export const getProductArcCategory = (
  category: ProductArcCategoryNode | null | undefined,
  allCategories: ProductArcCategoryNode[]
): { kind: ProductArcKind; category: ProductArcCategoryNode } | null => {
  if (!category) return null;

  const byId = new Map(allCategories.map(item => [item.id, item]));
  const visited = new Set<string>();
  let current: ProductArcCategoryNode | undefined = category;

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    if (isProductArcCategory(current, 'shoes')) return { kind: 'shoes', category: current };
    if (isProductArcCategory(current, 'watch')) return { kind: 'watch', category: current };
    current = current.parent_category_id ? byId.get(current.parent_category_id) : undefined;
  }

  return null;
};

export const getProductArcKind = (
  category: ProductArcCategoryNode | null | undefined,
  allCategories: ProductArcCategoryNode[]
): ProductArcKind | null => getProductArcCategory(category, allCategories)?.kind ?? null;
