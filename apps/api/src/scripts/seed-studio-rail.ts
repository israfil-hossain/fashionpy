import { ExecArgs, Logger } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
} from "@medusajs/framework/utils";

const RAIL_CATEGORY_HANDLES = ["men", "women", "baby"];
// Enough to fill the 12-up rail on desktop, without flagging the whole catalog.
const MAX_PER_CATEGORY = 12;

/**
 * Local demo data for the storefront Studio Rail: flags published products
 * in the Men / Women / Baby categories (the rail's tabs) with
 * `show_in_studio_rail` so the rail has a full rack instead of one item per
 * tab. Products without any image are skipped — the rail cannot render them.
 * Idempotent: already-flagged products are left untouched.
 */
export default async function seedStudioRail({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER) as Logger;
  const productModule: any = container.resolve(Modules.PRODUCT);
  const query: any = container.resolve("query");

  const categories = await productModule.listProductCategories({
    handle: RAIL_CATEGORY_HANDLES,
  });
  if (!categories.length) {
    throw new Error(
      "No Men/Women/Baby categories found — run the main seed first (bun run seed)"
    );
  }

  let flagged = 0;
  let already = 0;

  for (const category of categories) {
    const { data } = await query.graph({
      entity: "product_category",
      fields: [
        "products.id",
        "products.handle",
        "products.status",
        "products.thumbnail",
        "products.metadata",
        "products.images.url",
      ],
      filters: { id: category.id },
    });

    const products = (data[0]?.products ?? [])
      .filter(
        (product: any) =>
          product.status === "published" &&
          (product.thumbnail || product.images?.[0]?.url)
      )
      .sort((a: any, b: any) => a.handle.localeCompare(b.handle))
      .slice(0, MAX_PER_CATEGORY);

    for (const product of products) {
      const metadata = { ...(product.metadata ?? {}) };
      if (metadata.show_in_studio_rail === true) {
        already += 1;
        continue;
      }
      metadata.show_in_studio_rail = true;
      await productModule.updateProducts(product.id, { metadata });
      flagged += 1;
    }

    logger.info(
      `${category.handle}: ${products.length} rail products (${flagged} total flagged so far)`
    );
  }

  logger.info(
    `Studio rail seeding finished — flagged ${flagged} products, ${already} were already flagged.`
  );
}
