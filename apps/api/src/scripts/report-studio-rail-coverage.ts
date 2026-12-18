import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { ExecArgs, Logger } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import {
  classifyStudioRailProduct,
  studioRailTabLabel,
  type RailCategoryLike,
} from "../lib/studio-rail-coverage";

const PAGE_SIZE = 200;

const csvCell = (
  value: string | number | boolean | null | undefined
): string => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * Reports studio rail coverage per tab: which flagged products run on
 * dedicated portrait rail images and which still fall back to wide
 * gallery photos. Writes a CSV worklist (one row per flagged product)
 * to `studio-rail-coverage.csv` in the working directory. Read-only.
 */
export default async function reportStudioRailCoverage({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER) as Logger;
  const query: any = container.resolve("query");

  const { data: allCategories } = await query.graph({
    entity: "product_category",
    fields: ["id", "handle", "name", "parent_category_id", "metadata"],
    pagination: { skip: 0, take: 1000 },
  });
  const categories = (allCategories ?? []) as RailCategoryLike[];

  type Row = {
    tab: string;
    id: string;
    title: string;
    handle: string;
    status: string;
    backDedicated: boolean;
    backAr: number | null;
    backCutout: boolean;
    frontDedicated: boolean;
    frontAr: number | null;
    frontCutout: boolean;
    missing: string[];
  };

  const rows: Row[] = [];
  const byTab = new Map<
    string,
    { total: number; dedicated: number; partial: number; fallback: number }
  >();

  let cursor = 0;
  for (;;) {
    const { data } = await query.graph({
      entity: "product",
      fields: [
        "id",
        "title",
        "handle",
        "metadata",
        "thumbnail",
        "images.url",
        "categories.id",
        "categories.handle",
        "categories.name",
        "categories.parent_category_id",
        "categories.metadata",
      ],
      pagination: { skip: cursor, take: PAGE_SIZE },
    });

    const products = data ?? [];
    if (!products.length) break;

    for (const product of products) {
      const metadata = (product.metadata ?? {}) as Record<string, unknown>;
      const enabled =
        metadata.show_in_studio_rail === true ||
        metadata.show_in_studio_rail === "true";
      if (!enabled) continue;

      const coverage = classifyStudioRailProduct(product);
      const tab = studioRailTabLabel(
        (product.categories ?? []) as RailCategoryLike[],
        categories
      );

      rows.push({
        tab,
        id: product.id,
        title: product.title ?? "",
        handle: product.handle ?? "",
        status: coverage.status,
        backDedicated: coverage.back.dedicated,
        backAr: coverage.back.ar,
        backCutout: coverage.back.cutout,
        frontDedicated: coverage.front.dedicated,
        frontAr: coverage.front.ar,
        frontCutout: coverage.front.cutout,
        missing: coverage.missing,
      });

      const summary = byTab.get(tab) ?? {
        total: 0,
        dedicated: 0,
        partial: 0,
        fallback: 0,
      };
      summary.total += 1;
      summary[coverage.status === "gallery-fallback" ? "fallback" : coverage.status] += 1;
      byTab.set(tab, summary);
    }

    if (products.length < PAGE_SIZE) break;
    cursor += PAGE_SIZE;
  }

  const header = [
    "tab",
    "product_id",
    "title",
    "handle",
    "status",
    "side_dedicated",
    "side_ar",
    "side_cutout",
    "front_dedicated",
    "front_ar",
    "front_cutout",
    "missing",
  ];
  const lines = [
    header.join(","),
    ...rows.map((row) =>
      [
        row.tab,
        row.id,
        row.title,
        row.handle,
        row.status,
        row.backDedicated,
        row.backAr ?? "",
        row.backCutout,
        row.frontDedicated,
        row.frontAr ?? "",
        row.frontCutout,
        row.missing.join("; "),
      ]
        .map(csvCell)
        .join(",")
    ),
  ];
  const outputPath = join(process.cwd(), "studio-rail-coverage.csv");
  writeFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");

  for (const [tab, summary] of [...byTab.entries()].sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    logger.info(
      `Studio rail [${tab}] — ${summary.total} products: ${summary.dedicated} dedicated, ${summary.partial} partial, ${summary.fallback} gallery-fallback.`
    );
  }
  logger.info(
    `Studio rail coverage written to ${outputPath} (${rows.length} flagged products).`
  );
}
