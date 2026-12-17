import { ExecArgs, Logger } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
} from "@medusajs/framework/utils";
import {
  collectStudioRailBoxes,
  railImageUrlsForProduct,
} from "../lib/studio-rail-box";

const PAGE_SIZE = 200;

/**
 * Backfills `metadata.studio_rail_boxes` for products with dedicated studio
 * rail images, so the storefront can render each garment trimmed to its own
 * bounds (big, uncropped) without doing any image work at request time.
 * Idempotent: products whose boxes are already stored are skipped.
 */
export default async function backfillStudioRailBoxes({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER) as Logger;
  const productModule: any = container.resolve(Modules.PRODUCT);
  const query: any = container.resolve("query");

  let scanned = 0;
  let updated = 0;
  let computed = 0;
  let cursor = 0;

  for (;;) {
    const { data } = await query.graph({
      entity: "product",
      fields: ["id", "metadata", "thumbnail", "images.url"],
      pagination: { skip: cursor, take: PAGE_SIZE },
    });

    const products = data ?? [];
    if (!products.length) break;

    for (const product of products) {
      scanned += 1;
      const metadata = (product.metadata ?? {}) as Record<string, unknown>;
      const enabled =
        metadata.show_in_studio_rail === true ||
        metadata.show_in_studio_rail === "true";
      if (!enabled) continue;

      const urls = railImageUrlsForProduct(product);
      if (!urls.length) continue;

      const result = await collectStudioRailBoxes(metadata, urls);
      computed += result.computed;
      if (!result.changed) continue;

      await productModule.updateProducts(product.id, {
        metadata: { ...metadata, studio_rail_boxes: result.boxes },
      });
      updated += 1;
    }

    if (products.length < PAGE_SIZE) break;
    cursor += PAGE_SIZE;
  }

  logger.info(
    `Studio rail boxes backfill finished — scanned ${scanned} products, analysed ${computed} images, updated ${updated} products.`
  );
}
