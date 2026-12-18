import { ExecArgs, Logger } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
} from "@medusajs/framework/utils";
import type { IFileModuleService } from "@medusajs/framework/types";
import {
  collectStudioRailBoxes,
  collectStudioRailCutouts,
  makeStudioRailCutoutUploader,
  railImageUrlsForProduct,
} from "../lib/studio-rail-box";

const PAGE_SIZE = 200;

/**
 * Backfills `metadata.studio_rail_boxes` and `metadata.studio_rail_cutouts`
 * (transparent garment cutouts) for products flagged for the studio rail,
 * so the storefront can render each garment big, trimmed and with no
 * photo background, without doing any image work at request time.
 * Idempotent: products whose boxes and cutouts are already stored are
 * skipped.
 */
export default async function backfillStudioRailBoxes({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER) as Logger;
  const productModule: any = container.resolve(Modules.PRODUCT);
  const query: any = container.resolve("query");
  const upload = makeStudioRailCutoutUploader(
    container.resolve<IFileModuleService>(Modules.FILE)
  );

  let scanned = 0;
  let updated = 0;
  let computed = 0;
  let cutoutsComputed = 0;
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

      const cutoutsResult = await collectStudioRailCutouts(
        metadata,
        urls,
        upload
      ).catch(() => null);
      cutoutsComputed += cutoutsResult?.computed ?? 0;

      if (!result.changed && !cutoutsResult?.changed) continue;

      await productModule.updateProducts(product.id, {
        metadata: {
          ...metadata,
          studio_rail_boxes: result.boxes,
          ...(cutoutsResult?.changed
            ? { studio_rail_cutouts: cutoutsResult.cutouts }
            : {}),
        },
      });
      updated += 1;
    }

    if (products.length < PAGE_SIZE) break;
    cursor += PAGE_SIZE;
  }

  logger.info(
    `Studio rail backfill finished — scanned ${scanned} products, analysed ${computed} images, built ${cutoutsComputed} cutouts, updated ${updated} products.`
  );
}
