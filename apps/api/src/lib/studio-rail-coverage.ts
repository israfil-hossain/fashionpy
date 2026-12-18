import { readStudioRailBox, type StudioRailBox } from "./studio-rail-box";

/**
 * Coverage classification for the studio rail: which flagged products are
 * running on dedicated portrait rail images (slim slots, cutouts) and
 * which still fall back to wide gallery photos. Mirrors the storefront's
 * face selection (`StudioRail.tsx`) so the report matches what renders.
 */

export type RailProductLike = {
  metadata?: Record<string, unknown> | null;
  thumbnail?: string | null;
  images?: Array<{ url?: string | null }> | null;
};

const metadataUrl = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const distinctImages = (product: RailProductLike): string[] => {
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const image of product.images ?? []) {
    if (image?.url && !seen.has(image.url)) {
      seen.add(image.url);
      urls.push(image.url);
    }
  }

  if (product.thumbnail && !seen.has(product.thumbnail)) {
    urls.push(product.thumbnail);
  }

  return urls;
};

export const railFaceUrls = (
  product: RailProductLike
): { back: string | null; front: string | null; backView: string | null } => {
  const metadata = (product.metadata ?? {}) as Record<string, unknown>;
  const gallery = distinctImages(product);
  const thumbnail =
    metadataUrl(metadata.studio_rail_thumbnail) ?? product.thumbnail ?? null;
  if (!thumbnail) return { back: null, front: null, backView: null };

  const front =
    metadataUrl(metadata.studio_rail_front_image) ??
    gallery.find((url) => url !== thumbnail && url !== product.thumbnail) ??
    thumbnail;
  const backView =
    metadataUrl(metadata.studio_rail_back_image) ??
    gallery.find(
      (url) => url !== thumbnail && url !== product.thumbnail && url !== front
    ) ??
    gallery.find((url) => url !== front) ??
    null;

  return { back: thumbnail, front, backView };
};

export type RailFaceCoverage = {
  url: string | null;
  dedicated: boolean;
  ar: number | null;
  cutout: boolean;
};

export type RailCoverageStatus = "dedicated" | "partial" | "gallery-fallback";

export type RailCoverage = {
  status: RailCoverageStatus;
  back: RailFaceCoverage;
  front: RailFaceCoverage;
  backViewDedicated: boolean;
  missing: string[];
};

const readBoxMap = (
  metadata: Record<string, unknown>
): Record<string, StudioRailBox> => {
  const raw =
    metadata.studio_rail_boxes && typeof metadata.studio_rail_boxes === "object"
      ? (metadata.studio_rail_boxes as Record<string, unknown>)
      : {};
  const boxes: Record<string, StudioRailBox> = {};
  for (const [url, value] of Object.entries(raw)) {
    const box = readStudioRailBox(value);
    if (box) boxes[url] = box;
  }
  return boxes;
};

const readCutoutMap = (
  metadata: Record<string, unknown>
): Record<string, string> => {
  const raw =
    metadata.studio_rail_cutouts &&
    typeof metadata.studio_rail_cutouts === "object"
      ? (metadata.studio_rail_cutouts as Record<string, unknown>)
      : {};
  const cutouts: Record<string, string> = {};
  for (const [url, value] of Object.entries(raw)) {
    if (typeof value === "string" && value.trim()) cutouts[url] = value;
  }
  return cutouts;
};

export const classifyStudioRailProduct = (
  product: RailProductLike
): RailCoverage => {
  const metadata = (product.metadata ?? {}) as Record<string, unknown>;
  const boxes = readBoxMap(metadata);
  const cutouts = readCutoutMap(metadata);
  const faces = railFaceUrls(product);

  const face = (
    url: string | null,
    dedicatedUrl: string | null
  ): RailFaceCoverage => ({
    url,
    dedicated: dedicatedUrl !== null && url === dedicatedUrl,
    ar: url ? (boxes[url]?.ar ?? null) : null,
    cutout: url ? url in cutouts : false,
  });

  const back = face(faces.back, metadataUrl(metadata.studio_rail_thumbnail));
  const front = face(
    faces.front,
    metadataUrl(metadata.studio_rail_front_image)
  );
  const backViewDedicated =
    metadataUrl(metadata.studio_rail_back_image) !== null &&
    faces.backView === metadataUrl(metadata.studio_rail_back_image);

  const missing: string[] = [];
  if (!back.dedicated) missing.push("dedicated side image");
  if (!front.dedicated) missing.push("dedicated front image");
  if (!backViewDedicated) missing.push("dedicated back image");
  if (back.url && back.ar === null) missing.push("side box");
  if (front.url && front.ar === null) missing.push("front box");
  if (back.url && !back.cutout) missing.push("side cutout");
  if (front.url && !front.cutout) missing.push("front cutout");

  const status: RailCoverageStatus =
    back.dedicated &&
    front.dedicated &&
    back.ar !== null &&
    front.ar !== null &&
    back.cutout &&
    front.cutout
      ? "dedicated"
      : back.dedicated || front.dedicated
        ? "partial"
        : "gallery-fallback";

  return { status, back, front, backViewDedicated, missing };
};

export type RailCategoryLike = {
  id: string;
  handle?: string | null;
  name?: string | null;
  parent_category_id?: string | null;
  metadata?: Record<string, unknown> | null;
};

const LEGACY_MATCHERS: Record<string, string[]> = {
  men: ["men", "mens", "menswear"],
  women: ["women", "womens", "womenswear", "woman"],
  baby: ["baby", "babies", "kids", "kidswear"],
};

const tokensOf = (category: RailCategoryLike): Set<string> =>
  new Set(
    `${category.handle ?? ""} ${category.name ?? ""}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
  );

const isFlagged = (category: RailCategoryLike): boolean => {
  const value = category.metadata?.show_in_studio_rail;
  return value === true || value === "true";
};

const legacyTab = (category: RailCategoryLike): string | null => {
  const tokens = tokensOf(category);
  for (const [key, matchers] of Object.entries(LEGACY_MATCHERS)) {
    if (matchers.some((matcher) => tokens.has(matcher))) return key;
  }
  return null;
};

/**
 * The rail tab label for a product: walk its categories (and ancestors)
 * to the first flagged or legacy Men/Women/Baby category, mirroring the
 * storefront's tab resolution. Falls back to the product's own category
 * name, then "uncategorised".
 */
export const studioRailTabLabel = (
  productCategories: RailCategoryLike[],
  allCategories: RailCategoryLike[]
): string => {
  const byId = new Map(allCategories.map((category) => [category.id, category]));

  for (const start of productCategories) {
    let current: RailCategoryLike | undefined = start;
    const visited = new Set<string>();
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      if (isFlagged(current)) {
        return current.name?.trim() || current.handle || current.id;
      }
      const legacy = legacyTab(current);
      if (legacy) return legacy;
      current = current.parent_category_id
        ? byId.get(current.parent_category_id)
        : undefined;
    }
  }

  return productCategories[0]?.name?.trim() || "uncategorised";
};
