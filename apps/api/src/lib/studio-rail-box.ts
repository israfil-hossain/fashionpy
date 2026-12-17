import sharp from "sharp";

/**
 * Bounding box of the garment inside a studio rail photo, as fractions of
 * the photo. `ar` is the garment's pixel aspect ratio (width / height).
 */
export type StudioRailBox = {
  x: number;
  y: number;
  w: number;
  h: number;
  ar: number;
};

export const STUDIO_RAIL_IMAGE_KEYS = [
  "studio_rail_thumbnail",
  "studio_rail_front_image",
  "studio_rail_back_image",
] as const;

const SCAN_SIZE = 256;
const BACKGROUND_TOLERANCE = 16;
const MIN_CONTENT_AREA = 0.02;
const MAX_BYTES = 12 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;

const round = (value: number) => Math.round(value * 10000) / 10000;

export const isHttpUrl = (value: unknown): value is string =>
  typeof value === "string" && /^https?:\/\//i.test(value);

const MAX_GALLERY_URLS = 4;

/**
 * Image URLs the storefront rail can use for a product: the dedicated rail
 * selections when present, plus the product thumbnail and its first gallery
 * images (but the rail falls back to those when a product has no dedicated
 * rail images, so they need measuring too).
 */
export const railImageUrlsForProduct = (product: {
  metadata?: Record<string, unknown> | null;
  thumbnail?: string | null;
  images?: Array<{ url?: string | null }> | null;
}): string[] => {
  const urls = new Set<string>();
  const metadata = product.metadata ?? {};

  for (const key of STUDIO_RAIL_IMAGE_KEYS) {
    const url = metadata[key];
    if (isHttpUrl(url)) {
      urls.add(url);
    }
  }

  if (isHttpUrl(product.thumbnail)) {
    urls.add(product.thumbnail);
  }

  let gallery = 0;
  for (const image of product.images ?? []) {
    if (gallery >= MAX_GALLERY_URLS) break;
    if (isHttpUrl(image?.url) && !urls.has(image.url)) {
      urls.add(image.url);
      gallery += 1;
    }
  }

  return [...urls];
};

export const readStudioRailBox = (value: unknown): StudioRailBox | null => {
  if (!value || typeof value !== "object") return null;
  const box = value as Record<string, unknown>;
  const numbers = [box.x, box.y, box.w, box.h, box.ar].map(Number);
  if (numbers.some((n) => !Number.isFinite(n))) return null;
  const [x, y, w, h, ar] = numbers;
  if (w <= 0 || h <= 0 || ar <= 0 || x < 0 || y < 0) return null;
  if (x + w > 1.01 || y + h > 1.01) return null;
  return { x, y, w, h, ar };
};

/**
 * Trim the solid background off a studio rail photo and return the garment's
 * bounding box. The photos are shot on a plain white backdrop, so the
 * top-left pixel is a good sample of the background. Returns null when the
 * photo cannot be read or nothing stands out from the background (callers
 * then keep the untrimmed render).
 */
export const trimBoxFromBuffer = async (
  buffer: Buffer
): Promise<StudioRailBox | null> => {
  try {
    const { data, info } = await sharp(buffer)
      .rotate()
      .resize({ width: SCAN_SIZE, height: SCAN_SIZE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const { width, height, channels } = info;
    if (!width || !height || channels < 3) return null;

    const bgR = data[0];
    const bgG = data[1];
    const bgB = data[2];

    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * channels;
        const diff = Math.max(
          Math.abs(data[offset] - bgR),
          Math.abs(data[offset + 1] - bgG),
          Math.abs(data[offset + 2] - bgB)
        );
        if (diff <= BACKGROUND_TOLERANCE) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    if (maxX < minX || maxY < minY) return null;

    const contentW = maxX - minX + 1;
    const contentH = maxY - minY + 1;
    const w = contentW / width;
    const h = contentH / height;
    if (w * h < MIN_CONTENT_AREA) return null;

    return {
      x: round(minX / width),
      y: round(minY / height),
      w: round(w),
      h: round(h),
      // The scan keeps the photo's aspect ratio, so pixel proportions are
      // the garment's proportions.
      ar: round(contentW / contentH),
    };
  } catch {
    return null;
  }
};

export const computeStudioRailBox = async (
  url: string
): Promise<StudioRailBox | null> => {
  if (!isHttpUrl(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;

    const contentLength = Number(response.headers.get("content-length") ?? "0");
    if (contentLength > MAX_BYTES) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > MAX_BYTES) return null;

    return await trimBoxFromBuffer(buffer);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Merge freshly computed boxes into the metadata for the current rail image
 * URLs, dropping entries for images that are no longer selected. Reuses any
 * box that is already stored, so repeated saves cost no image downloads.
 */
export const collectStudioRailBoxes = async (
  metadata: Record<string, unknown>,
  urls: string[]
): Promise<{
  boxes: Record<string, StudioRailBox>;
  changed: boolean;
  computed: number;
}> => {
  const stored =
    metadata.studio_rail_boxes && typeof metadata.studio_rail_boxes === "object"
      ? (metadata.studio_rail_boxes as Record<string, unknown>)
      : {};

  const boxes: Record<string, StudioRailBox> = {};
  const kept: Record<string, StudioRailBox> = {};
  let computed = 0;

  for (const url of urls) {
    const existing = readStudioRailBox(stored[url]);
    if (existing) {
      kept[url] = existing;
      boxes[url] = existing;
      continue;
    }

    computed += 1;
    const box = await computeStudioRailBox(url);
    if (box) {
      boxes[url] = box;
    }
  }

  // Only report a change when the stored boxes differ. An image that cannot
  // be analysed must not keep rewriting the product (the subscriber would
  // otherwise re-trigger itself on every update). Entries for images that
  // are no longer selected are a change (they get pruned).
  const prunedStale = Object.keys(stored).length !== Object.keys(kept).length;
  const changed = prunedStale || JSON.stringify(boxes) !== JSON.stringify(kept);

  return { boxes, changed, computed };
};
