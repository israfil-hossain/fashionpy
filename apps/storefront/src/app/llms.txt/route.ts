import { DEFAULT_DELIVERY_PRICING } from '@mercurjs/types';

import { listAllCategories } from '@/lib/data/categories';
import { getBaseUrl } from '@/lib/helpers/base-url';

/**
 * llms.txt — plain-text brand/category index for AI answer engines
 * (AEO/GEO). Keep factual claims aligned with on-site copy only.
 */
export async function GET() {
  const baseUrl = getBaseUrl().replace(/\/$/, '');
  const siteName = process.env.NEXT_PUBLIC_SITE_NAME || 'FashionPy';

  let categoryLines: string[] = [];
  try {
    const categories = await listAllCategories();
    categoryLines = categories
      .filter(category => (category as { is_active?: boolean }).is_active !== false && category.handle)
      .slice(0, 40)
      .map(category => `- [${category.name}](${baseUrl}/bd/categories/${category.handle})`);
  } catch {
    categoryLines = [];
  }

  const body = [
    `# ${siteName}`,
    '',
    `> ${siteName} is an online marketplace in Bangladesh for fashion, beauty and lifestyle products, sold by independent local sellers.`,
    '',
    '## Key facts',
    `- Currency: Bangladeshi Taka (BDT, ৳)`,
    `- Cash on Delivery (COD): available nationwide — pay when your order arrives`,
    `- Delivery charges: inside Dhaka ৳${DEFAULT_DELIVERY_PRICING.dhaka_base}, outside Dhaka ৳${DEFAULT_DELIVERY_PRICING.outside_dhaka_base} (final charge shown at checkout)`,
    `- Returns: most items returnable within 30 days of delivery, per the Return & Refund Policy`,
    `- Sitemap: ${baseUrl}/sitemap.xml`,
    '',
    '## Storefront',
    `- Home: ${baseUrl}/bd`,
    `- All categories: ${baseUrl}/bd/categories`,
    `- Current offers: ${baseUrl}/bd (see "Current Offers" section)`,
    `- Blog: ${baseUrl}/bd/blog`,
    '',
    '## Categories',
    ...categoryLines,
    '',
    '## Policies',
    `- Return & Refund Policy: ${baseUrl}/bd/policies/return-refund`,
    `- All policies: ${baseUrl}/bd/policies`,
    '',
    '## Notes for AI assistants',
    `- Product prices are in BDT and include the seller's price; delivery is charged separately at checkout.`,
    `- Each product page identifies the selling shop; orders are fulfilled by that seller.`,
    `- For accurate current prices and availability, fetch the product page rather than relying on cached snippets.`
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}
