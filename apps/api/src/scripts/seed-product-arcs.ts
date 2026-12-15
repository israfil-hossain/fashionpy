import { ExecArgs, Logger } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
} from "@medusajs/framework/utils";
import { ProductStatus } from "@mercurjs/types";
import {
  createOffersWorkflow,
  createProductsWorkflow,
} from "@mercurjs/core/workflows";
import { createProductCategoriesWorkflow } from "@medusajs/medusa/core-flows";

const SHOE_LEAF_HANDLES = ["low-top", "high-top", "retro"];

const WATCHES = [
  {
    title: "Meridian Chrono Steel",
    description: "Meridian Chrono with a brushed steel case and bracelet.",
    priceBdt: 38900,
    image:
      "https://images.unsplash.com/photo-1524592094714-0f0654e20314?auto=format&fit=crop&w=900&q=80",
    straps: ["Steel", "Leather"],
  },
  {
    title: "Aurora Minimal Leather",
    description: "Aurora Minimal with a slim dial and tan leather strap.",
    priceBdt: 21900,
    image:
      "https://images.unsplash.com/photo-1434056886845-dac89ffe9b56?auto=format&fit=crop&w=900&q=80",
    straps: ["Leather", "Steel"],
  },
  {
    title: "Solstice Gold Classic",
    description: "Solstice Gold Classic dress watch with a mesh bracelet.",
    priceBdt: 45900,
    image:
      "https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=900&q=80",
    straps: ["Steel", "Leather"],
  },
  {
    title: "Nightfall Black Chrono",
    description: "Nightfall black chronograph with a matte steel bracelet.",
    priceBdt: 42900,
    image:
      "https://images.unsplash.com/photo-1547996160-81dfa63595aa?auto=format&fit=crop&w=900&q=80",
    straps: ["Steel", "Leather"],
  },
  {
    title: "Vertex Smart Watch",
    description: "Vertex smart watch with an always-on display.",
    priceBdt: 28900,
    image:
      "https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=900&q=80",
    straps: ["Leather", "Steel"],
  },
  {
    title: "Heritage Wrist Classic",
    description: "Heritage wrist classic with a brown leather strap.",
    priceBdt: 32900,
    image:
      "https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=900&q=80",
    straps: ["Leather", "Steel"],
  },
];

/**
 * Local demo data for the Shoes Arc / Watch Arc storefront sections:
 * flags the seeded sneaker leaf categories for the Shoes Arc and creates a
 * Watches category with strap-variant products + offers for the Watch Arc.
 * Idempotent: existing categories/products are reused or skipped.
 */
export default async function seedProductArcs({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER) as Logger;
  const productModule: any = container.resolve(Modules.PRODUCT);
  const query: any = container.resolve("query");

  // 1. Flag existing sneaker leaf categories for the Shoes Arc.
  const shoeCats = await productModule.listProductCategories({
    handle: SHOE_LEAF_HANDLES,
  });
  for (const category of shoeCats) {
    await productModule.updateProductCategories(category.id, {
      metadata: {
        ...(category.metadata ?? {}),
        show_in_shoes_arc: true,
      },
    });
    logger.info(`Flagged category ${category.handle} for Shoes Arc`);
  }

  // 2. Watches category (flagged for the Watch Arc).
  let [watchCategory] = await productModule.listProductCategories({
    handle: "watches",
  });
  if (!watchCategory) {
    const { result } = await createProductCategoriesWorkflow(container).run({
      input: {
        product_categories: [
          {
            name: "Watches",
            handle: "watches",
            is_active: true,
            rank: 6,
            metadata: { show_in_watch_arc: true },
          } as any,
        ],
      },
    });
    watchCategory = result[0];
    logger.info(`Created Watches category ${watchCategory.id}`);
  } else {
    await productModule.updateProductCategories(watchCategory.id, {
      metadata: {
        ...(watchCategory.metadata ?? {}),
        show_in_watch_arc: true,
      },
    });
    logger.info("Flagged Watches category for Watch Arc");
  }

  // 3. Demo seller + member + stock location + shipping profile (from seed data).
  const { data: sellers } = await query.graph({
    entity: "seller",
    fields: ["id", "email", "name"],
  });
  const seller = sellers[0];
  if (!seller) {
    throw new Error("No seller found — run the main seed first (bun run seed)");
  }

  const { data: members } = await query.graph({
    entity: "member",
    fields: ["id", "email"],
    filters: { email: seller.email },
  });
  const memberId = members[0].id;

  const { data: locationLinks } = await query.graph({
    entity: "stock_location_seller",
    fields: ["seller_id", "stock_location.id"],
    filters: { seller_id: seller.id },
  });
  const stockLocationId = locationLinks[0]?.stock_location?.id;
  if (!stockLocationId) {
    throw new Error(`Seller ${seller.email} has no stock location`);
  }

  const { data: profiles } = await query.graph({
    entity: "shipping_profile",
    fields: ["id"],
    filters: { name: "Marketplace Shipping" },
  });
  let shippingProfileId = profiles[0]?.id;
  if (!shippingProfileId) {
    const productsWithProfile = await productModule.listProducts(
      {},
      { select: ["shipping_profile_id"], take: 20 }
    );
    shippingProfileId = productsWithProfile.find(
      (p: any) => p.shipping_profile_id
    )?.shipping_profile_id;
  }
  if (!shippingProfileId) {
    throw new Error("No shipping profile found on existing products");
  }

  // 4. Watch products (skip ones that already exist).
  const handles = WATCHES.map((w) => w.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  const existing = await productModule.listProducts({ handle: handles });
  const existingHandles = new Set(existing.map((p: any) => p.handle));
  const toCreate = WATCHES.filter((_, i) => !existingHandles.has(handles[i]));

  if (toCreate.length) {
    await createProductsWorkflow(container).run({
      input: {
        created_by: memberId,
        products: toCreate.map((watch) => ({
          title: watch.title,
          handle: watch.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          description: watch.description,
          category_ids: [watchCategory.id],
          status: ProductStatus.PUBLISHED,
          thumbnail: watch.image,
          images: [{ url: watch.image }],
          attributes: [
            {
              title: "Strap",
              type: "multi_select",
              is_variant_axis: true,
              values: watch.straps,
            },
          ],
          variants: watch.straps.map((strap) => ({
            title: strap,
            sku: `${watch.title.toUpperCase().replace(/[^A-Z0-9]+/g, "-")}-${strap.toUpperCase()}`,
            options: { Strap: strap },
          })),
        })),
      } as any,
    });
    logger.info(`Created ${toCreate.length} watch products`);
  } else {
    logger.info("Watch products already exist, skipping creation");
  }

  // 5. Offers for watch variants that don't have one yet.
  const { data: watchProducts } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "variants.id", "variants.sku"],
    filters: { handle: handles },
  });

  const { data: existingOffers } = await query.graph({
    entity: "offer",
    fields: ["id", "variant_id"],
    filters: {
      variant_id: watchProducts.flatMap((p: any) =>
        p.variants.map((v: any) => v.id)
      ),
    },
  });
  const offeredVariantIds = new Set(
    existingOffers.map((o: any) => o.variant_id)
  );

  const priceByHandle = new Map(WATCHES.map((w) => [
    w.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    w.priceBdt,
  ]));

  const offers: any[] = [];
  for (const product of watchProducts) {
    for (const variant of product.variants ?? []) {
      if (offeredVariantIds.has(variant.id)) continue;
      const sku = `OFFER-ARC-${variant.sku}`;
      offers.push({
        seller_id: seller.id,
        created_by: memberId,
        sku,
        variant_id: variant.id,
        shipping_profile_id: shippingProfileId,
        inventory_items: [
          {
            sku,
            stock_levels: [
              { location_id: stockLocationId, stocked_quantity: 500 },
            ],
          },
        ],
        prices: [
          {
            amount: priceByHandle.get(product.handle) ?? 29900,
            currency_code: "bdt",
          },
        ],
      });
    }
  }

  if (offers.length) {
    await createOffersWorkflow(container).run({ input: { offers } });
    logger.info(`Created ${offers.length} watch offers`);
  } else {
    logger.info("Watch offers already exist, skipping");
  }

  // 6. Offers for products in the flagged shoe leaf categories (this local
  // DB's original offers were purged; without offers their variants carry
  // no price and the arc tag would be blank).
  const shoeProductsById = new Map<string, any>();
  for (const category of shoeCats) {
    const { data: categoryProducts } = await query.graph({
      entity: "product_category",
      fields: [
        "products.id",
        "products.title",
        "products.variants.id",
        "products.variants.sku",
      ],
      filters: { id: category.id },
    });
    const products = categoryProducts[0]?.products ?? [];
    for (const product of products) {
      shoeProductsById.set(product.id, {
        id: product.id,
        title: product.title,
        variants: (product.variants ?? []).map((v: any) => ({
          id: v.id,
          sku: v.sku,
        })),
      });
    }
  }
  const shoeProducts = [...shoeProductsById.values()];

  const shoeVariantIds = (shoeProducts ?? []).flatMap((p: any) =>
    (p.variants ?? []).map((v: any) => v.id)
  );
  const { data: existingShoeOffers } = shoeVariantIds.length
    ? await query.graph({
        entity: "offer",
        fields: ["id", "variant_id"],
        filters: { variant_id: shoeVariantIds },
      })
    : { data: [] };
  const shoeOfferedIds = new Set(
    (existingShoeOffers ?? []).map((o: any) => o.variant_id)
  );

  const shoeOffers: any[] = [];
  (shoeProducts ?? []).forEach((product: any, productIndex: number) => {
    const price = 9900 + (productIndex % 5) * 1500;
    for (const variant of product.variants ?? []) {
      if (shoeOfferedIds.has(variant.id)) continue;
      const sku = `OFFER-ARC-${variant.sku}`;
      shoeOffers.push({
        seller_id: seller.id,
        created_by: memberId,
        sku,
        variant_id: variant.id,
        shipping_profile_id: shippingProfileId,
        inventory_items: [
          {
            sku,
            stock_levels: [
              { location_id: stockLocationId, stocked_quantity: 500 },
            ],
          },
        ],
        prices: [{ amount: price, currency_code: "bdt" }],
      });
    }
  });

  if (shoeOffers.length) {
    await createOffersWorkflow(container).run({ input: { offers: shoeOffers } });
    logger.info(`Created ${shoeOffers.length} shoe offers`);
  } else {
    logger.info("Shoe offers already exist, skipping");
  }

  logger.info("Product arc seeding finished.");
}
