export type ProductArcKind = 'shoes' | 'watch';

export type ProductArcVariant = {
  id: string;
  title?: string | null;
  options?:
    | Array<{
        value: string;
        option?: { title?: string | null } | null;
      }>
    | null;
  images?: Array<{ url?: string | null }> | null;
};

export type ProductArcItem = {
  id: string;
  handle: string;
  title: string;
  thumbnail: string | null;
  variants?: ProductArcVariant[];
  price?: string;
  originalPrice?: string;
};
