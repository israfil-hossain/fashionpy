export type AnalyticsItem = {
  item_id: string;
  item_name: string;
  affiliation?: string;
  coupon?: string;
  discount?: number;
  index?: number;
  item_brand?: string;
  item_category?: string;
  item_category2?: string;
  item_category3?: string;
  item_list_id?: string;
  item_list_name?: string;
  item_variant?: string;
  location_id?: string;
  price: number;
  quantity?: number;
};

type DataLayerObject = Record<string, unknown> & { event?: string };

declare global {
  interface Window {
    dataLayer: DataLayerObject[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** Push a GA4/GTM ecommerce (or custom) event onto the dataLayer. */
export const trackEvent = (event: string, params: Record<string, unknown> = {}): void => {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, ...params });
};

export const buildAnalyticsItem = (input: {
  id: string;
  name: string;
  price?: number | null;
  brand?: string | null;
  category?: string | null;
  variant?: string | null;
  quantity?: number;
  index?: number;
  listId?: string;
  listName?: string;
}): AnalyticsItem => ({
  item_id: input.id,
  item_name: input.name,
  price: input.price ?? 0,
  item_brand: input.brand || undefined,
  item_category: input.category || undefined,
  item_variant: input.variant || undefined,
  quantity: input.quantity ?? 1,
  index: input.index,
  item_list_id: input.listId,
  item_list_name: input.listName
});
