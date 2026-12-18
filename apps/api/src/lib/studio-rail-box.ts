import { createHash } from "node:crypto";

import type { IFileModuleService } from "@medusajs/framework/types";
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
const CUTOUT_MAX_EDGE = 1200;
const CUTOUT_TOLERANCE = 36;
const CUTOUT_FEATHER = 72;
const CUTOUT_MIN_BORDER_SOLID = 0.8;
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

const fetchImageBuffer = async (url: string): Promise<Buffer | null> => {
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

    return buffer;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

export const computeStudioRailBox = async (
  url: string
): Promise<StudioRailBox | null> => {
  const buffer = await fetchImageBuffer(url);
  if (!buffer) return null;
  return trimBoxFromBuffer(buffer);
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

/**
 * Build a transparent cutout of the garment: the measured garment box is
 * cropped, and the solid backdrop is keyed out to alpha. Only pixels
 * reachable from the photo border within tolerance of the corner colour
 * become transparent, so white regions enclosed by the garment (a white
 * panel on a white backdrop) stay opaque. The border must be mostly the
 * corner colour — photos with modelled or busy backgrounds are skipped
 * and keep their normal render. Returns the webp bytes plus the box the
 * crop came from.
 */
export const buildCutoutFromBuffer = async (
  buffer: Buffer
): Promise<{ buffer: Buffer; box: StudioRailBox } | null> => {
  try {
    const box = await trimBoxFromBuffer(buffer);
    if (!box) return null;

    const { data, info } = await sharp(buffer)
      .rotate()
      .resize({
        width: CUTOUT_MAX_EDGE,
        height: CUTOUT_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const { width, height, channels } = info;
    if (!width || !height || channels !== 4) return null;

    const diffAt = (x: number, y: number, bgR: number, bgG: number, bgB: number) => {
      const offset = (y * width + x) * channels;
      return Math.max(
        Math.abs(data[offset] - bgR),
        Math.abs(data[offset + 1] - bgG),
        Math.abs(data[offset + 2] - bgB)
      );
    };

    const patch = Math.max(1, Math.min(8, Math.floor(width / 32), Math.floor(height / 32)));
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    let samples = 0;
    for (let y = 0; y < patch; y++) {
      for (let x = 0; x < patch; x++) {
        const offset = y * width * channels + x * channels;
        bgR += data[offset];
        bgG += data[offset + 1];
        bgB += data[offset + 2];
        samples += 1;
      }
    }
    bgR = Math.round(bgR / samples);
    bgG = Math.round(bgG / samples);
    bgB = Math.round(bgB / samples);

    const diffs = new Uint8Array(width * height);
    let borderTotal = 0;
    let borderSolid = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const diff = diffAt(x, y, bgR, bgG, bgB);
        diffs[y * width + x] = Math.min(255, diff);
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
          borderTotal += 1;
          if (diff <= CUTOUT_TOLERANCE) borderSolid += 1;
        }
      }
    }
    if (borderTotal === 0 || borderSolid / borderTotal < CUTOUT_MIN_BORDER_SOLID) {
      return null;
    }

    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    let tail = 0;
    const seed = (index: number) => {
      if (!visited[index] && diffs[index] <= CUTOUT_TOLERANCE) {
        visited[index] = 1;
        queue[tail++] = index;
      }
    };
    for (let x = 0; x < width; x++) {
      seed(x);
      seed((height - 1) * width + x);
    }
    for (let y = 0; y < height; y++) {
      seed(y * width);
      seed(y * width + width - 1);
    }
    for (let head = 0; head < tail; head++) {
      const index = queue[head];
      const x = index % width;
      const y = Math.floor(index / width);
      const neighbours = [
        x > 0 ? index - 1 : -1,
        x < width - 1 ? index + 1 : -1,
        y > 0 ? index - width : -1,
        y < height - 1 ? index + width : -1,
      ];
      for (const next of neighbours) {
        if (next >= 0) seed(next);
      }
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        const offset = index * channels;
        if (visited[index]) {
          data[offset + 3] = 0;
          continue;
        }
        const touchesBg =
          (x > 0 && visited[index - 1]) ||
          (x < width - 1 && visited[index + 1]) ||
          (y > 0 && visited[index - width]) ||
          (y < height - 1 && visited[index + width]);
        if (touchesBg && diffs[index] < CUTOUT_FEATHER) {
          const ratio = (diffs[index] - CUTOUT_TOLERANCE) / (CUTOUT_FEATHER - CUTOUT_TOLERANCE);
          data[offset + 3] = Math.round(255 * Math.max(0, Math.min(1, ratio)));
        } else {
          data[offset + 3] = 255;
        }
      }
    }

    const left = Math.max(0, Math.min(width - 1, Math.round(box.x * width)));
    const top = Math.max(0, Math.min(height - 1, Math.round(box.y * height)));
    const cropW = Math.max(1, Math.min(width - left, Math.round(box.w * width)));
    const cropH = Math.max(1, Math.min(height - top, Math.round(box.h * height)));

    const webp = await sharp(data, { raw: { width, height, channels: 4 } })
      .extract({ left, top, width: cropW, height: cropH })
      .webp({ quality: 85, alphaQuality: 90 })
      .toBuffer();

    return { buffer: webp, box };
  } catch {
    return null;
  }
};

export const computeStudioRailCutout = async (
  url: string
): Promise<{ buffer: Buffer; box: StudioRailBox } | null> => {
  const buffer = await fetchImageBuffer(url);
  if (!buffer) return null;
  return buildCutoutFromBuffer(buffer);
};

export const studioRailCutoutFilename = (url: string): string =>
  `studio-rail/${createHash("sha256").update(url).digest("hex").slice(0, 32)}.webp`;

/**
 * Merge transparent cutouts into the metadata for the current rail image
 * URLs, uploading each newly built one through `upload`. Same change
 * semantics as the boxes collector: a failed build/upload stores nothing
 * and reports no change, so the subscriber cannot loop on it.
 */
export const collectStudioRailCutouts = async (
  metadata: Record<string, unknown>,
  urls: string[],
  upload: (filename: string, content: Buffer) => Promise<string | null>
): Promise<{
  cutouts: Record<string, string>;
  changed: boolean;
  computed: number;
}> => {
  const storedRaw =
    metadata.studio_rail_cutouts &&
    typeof metadata.studio_rail_cutouts === "object"
      ? (metadata.studio_rail_cutouts as Record<string, unknown>)
      : {};
  const stored: Record<string, string> = {};
  for (const [url, value] of Object.entries(storedRaw)) {
    if (typeof value === "string" && value.trim()) stored[url] = value;
  }

  const cutouts: Record<string, string> = {};
  const kept: Record<string, string> = {};
  let computed = 0;

  for (const url of urls) {
    const existing = stored[url];
    if (existing) {
      kept[url] = existing;
      cutouts[url] = existing;
      continue;
    }

    computed += 1;
    const built = await computeStudioRailCutout(url);
    if (!built) continue;

    const uploaded = await upload(studioRailCutoutFilename(url), built.buffer).catch(
      () => null
    );
    if (uploaded) cutouts[url] = uploaded;
  }

  const prunedStale = Object.keys(stored).length !== Object.keys(kept).length;
  const changed = prunedStale || JSON.stringify(cutouts) !== JSON.stringify(kept);

  return { cutouts, changed, computed };
};

/** Upload one cutout through the Medusa file module; returns its public URL. */
export const makeStudioRailCutoutUploader = (
  fileModule: Pick<IFileModuleService, "createFiles">
): ((filename: string, content: Buffer) => Promise<string | null>) =>
  async (filename, content) => {
    const [file] = await fileModule.createFiles([
      {
        filename,
        mimeType: "image/webp",
        content: content.toString("base64"),
        access: "public",
      },
    ]);
    return file?.url ?? null;
  };
