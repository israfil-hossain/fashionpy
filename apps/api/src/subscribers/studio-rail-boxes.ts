import { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import {
  collectStudioRailBoxes,
  railImageUrlsForProduct,
} from "../lib/studio-rail-box";

type EventPayload = { id?: string };

/**
 * When a seller saves studio rail images on a product, measure the garment
 * bounds of the newly selected photos and store them in metadata so the
 * storefront can render them trimmed (big, uncropped) with no runtime cost.
 * The metadata write emits another product.updated; that pass finds every
 * box already stored and exits without writing, so there is no event loop.
 */
export default async function studioRailBoxesHandler({
  event,
  container,
}: SubscriberArgs<EventPayload | EventPayload[]>) {
  const payloads = Array.isArray(event.data) ? event.data : [event.data];
  const id = payloads.find((payload) => payload?.id)?.id;
  if (!id) return;

  const query: any = container.resolve(ContainerRegistrationKeys.QUERY);
  const productModule: any = container.resolve(Modules.PRODUCT);

  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "metadata", "thumbnail", "images.url"],
    filters: { id },
  });

  const product = data?.[0];
  if (!product) return;

  const metadata = (product.metadata ?? {}) as Record<string, unknown>;
  const enabled =
    metadata.show_in_studio_rail === true ||
    metadata.show_in_studio_rail === "true";
  if (!enabled) return;

  const urls = railImageUrlsForProduct(product);
  if (!urls.length) return;

  const result = await collectStudioRailBoxes(metadata, urls);
  if (!result.changed) return;

  await productModule.updateProducts(product.id, {
    metadata: { ...metadata, studio_rail_boxes: result.boxes },
  });
}

export const config: SubscriberConfig = {
  event: ["product.updated"],
  context: {
    subscriberId: "studio-rail-boxes-handler",
  },
};
