export type StudioRailVariant = {
  id: string;
  title?: string | null;
  options?:
    | Array<{
        value: string;
        option?: { title?: string | null } | null;
      }>
    | null;
};

/** Bounding box of the garment inside a dedicated rail photo, as fractions
 *  of the photo; `ar` is the garment width / height in pixels. */
export type StudioRailBox = {
  x: number;
  y: number;
  w: number;
  h: number;
  ar: number;
};

export type StudioRailItem = {
  id: string;
  handle: string;
  title: string;
  thumbnail: string | null;
  /** Trim box for the thumbnail when it is a dedicated rail image. */
  thumbnailBox?: StudioRailBox;
  /** Transparent cutout of the thumbnail (already cropped to the garment
   *  box on the server), when one was generated. */
  thumbnailCutout?: string;
  /** First image that differs from the hanging thumbnail — shown on the
   *  rail when a garment turns to the front, and by quick view. */
  frontImage?: string | null;
  /** Trim box for the front image when it was measured. */
  frontBox?: StudioRailBox;
  /** Transparent cutout of the front image, when one was generated. */
  frontCutout?: string;
  /** Second distinct image — the quick view's Back tab. */
  backImage?: string | null;
  /** Transparent cutout of the back image, when one was generated. */
  backCutout?: string;
  variants?: StudioRailVariant[];
  price?: string;
  originalPrice?: string;
};

export type StudioRailGroup = {
  key: string;
  label: string;
  items: StudioRailItem[];
};
