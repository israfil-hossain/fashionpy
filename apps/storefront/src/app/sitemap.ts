import type { MetadataRoute } from 'next';

import { listBlogPosts } from '@/lib/data/blog-posts';
import { listAllCategories } from '@/lib/data/categories';
import { listCollections } from '@/lib/data/collections';
import { listPolicies } from '@/lib/data/policies';
import { listProducts } from '@/lib/data/products';
import { listRegions } from '@/lib/data/regions';
import { getBaseUrl } from '@/lib/helpers/base-url';
import { getStorefrontLocales } from '@/lib/helpers/hreflang';

export const revalidate = 3600;

type SitemapEntry = MetadataRoute.Sitemap[number];

const toDate = (value?: string | null): Date | undefined => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

const buildEntry = ({
  baseUrl,
  locales,
  path,
  lastModified,
  changeFrequency,
  priority,
  images
}: {
  baseUrl: string;
  locales: string[];
  path: string;
  lastModified?: Date;
  changeFrequency?: SitemapEntry['changeFrequency'];
  priority?: number;
  images?: string[];
}): SitemapEntry[] =>
  locales.map(locale => ({
    url: `${baseUrl}/${locale}${path}`,
    lastModified,
    changeFrequency,
    priority,
    ...(images?.length ? { images } : {}),
    alternates: {
      languages: Object.fromEntries([
        ...locales.map(item => [item, `${baseUrl}/${item}${path}`]),
        ['x-default', `${baseUrl}/${locales[0]}${path}`]
      ])
    }
  }));

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!process.env.NEXT_PUBLIC_BASE_URL && process.env.NODE_ENV === 'production') {
    // Every sitemap/canonical URL is built from this env var; the localhost
    // fallback would silently make the whole sitemap unindexable.
    console.warn(
      '[sitemap] NEXT_PUBLIC_BASE_URL is not set in production; URLs fall back to http://localhost:3000. Set it to the public origin.'
    );
  }
  const baseUrl = getBaseUrl().replace(/\/$/, '');

  let allLocales: string[] = [];
  try {
    allLocales = getStorefrontLocales(await listRegions());
  } catch {
    allLocales = [];
  }
  if (!allLocales.length) {
    allLocales = [process.env.NEXT_PUBLIC_DEFAULT_REGION || 'bd'];
  }
  const primaryLocale = allLocales[0];

  // Submitting every region-country copy of every page makes Google index one
  // canonical per cluster and report the rest as "Alternate page with proper
  // canonical tag". Default to the primary locale only; set
  // NEXT_PUBLIC_SITEMAP_LOCALES=bd,in (etc.) to submit more locales.
  const allowlist = (process.env.NEXT_PUBLIC_SITEMAP_LOCALES || '')
    .split(',')
    .map(locale => locale.trim())
    .filter(Boolean);
  const locales = allowlist.length
    ? allLocales.filter(locale => allowlist.includes(locale))
    : [primaryLocale];
  const sitemapLocales = locales.length ? locales : [primaryLocale];

  const entries: SitemapEntry[] = [];

  for (const path of ['', '/categories', '/blog', '/policies']) {
    entries.push(
      ...buildEntry({
        baseUrl,
        locales: sitemapLocales,
        path,
        changeFrequency: path === '' ? 'daily' : 'weekly',
        priority: path === '' ? 1 : 0.8
      })
    );
  }

  // Products (paginated; images included for Google Images).
  try {
    let pageParam = 1;
    let guard = 0;
    while (guard < 100) {
      guard += 1;
      const { response, nextPage } = await listProducts({
        countryCode: primaryLocale,
        pageParam,
        queryParams: {
          limit: 100,
          fields: 'id,handle,thumbnail,created_at,updated_at,*images'
        }
      });
      for (const product of response.products) {
        if (!product.handle) continue;
        entries.push(
          ...buildEntry({
            baseUrl,
            locales: sitemapLocales,
            path: `/products/${product.handle}`,
            lastModified: toDate(product.updated_at) ?? toDate(product.created_at),
            changeFrequency: 'weekly',
            priority: 0.9,
            images: (product.images ?? [])
              .map(image => image.url)
              .filter((url): url is string => Boolean(url))
          })
        );
      }
      if (!nextPage) break;
      pageParam = nextPage;
    }
  } catch {
    // Sitemap must never hard-fail the route; partial coverage beats a 500.
  }

  // Categories.
  try {
    const categories = await listAllCategories();
    for (const category of categories) {
      if ((category as { is_active?: boolean }).is_active === false || !category.handle) continue;
      entries.push(
          ...buildEntry({
            baseUrl,
            locales: sitemapLocales,
            path: `/categories/${category.handle}`,
          changeFrequency: 'weekly',
          priority: 0.8
        })
      );
    }
  } catch {}

  // Collections. `listCollections` reports the page size as `count`, so page
  // until a short page comes back (previously capped at the first 100).
  try {
    let offset = 0;
    let guard = 0;
    while (guard < 100) {
      guard += 1;
      const { collections } = await listCollections({
        limit: '100',
        offset: String(offset),
      });
      for (const collection of collections) {
        if (!collection.handle) continue;
        entries.push(
          ...buildEntry({
            baseUrl,
            locales: sitemapLocales,
            path: `/collections/${collection.handle}`,
            lastModified: toDate(collection.updated_at),
            changeFrequency: 'weekly',
            priority: 0.7
          })
        );
      }
      if (collections.length < 100) break;
      offset += collections.length;
    }
  } catch {}

  // Blog posts. Posts are region-scoped (their pages 404 under locales they
  // aren't published for), so fetch per sitemap locale and only submit the
  // URLs that resolve there.
  try {
    for (const locale of sitemapLocales) {
      let page = 1;
      let guard = 0;
      while (guard < 50) {
        guard += 1;
        const { blog_posts, count } = await listBlogPosts({
          countryCode: locale,
          page,
          limit: 100
        });
        for (const post of blog_posts) {
          entries.push(
            ...buildEntry({
              baseUrl,
              locales: [locale],
              path: `/blog/${post.slug}`,
              lastModified: toDate(post.published_at),
              changeFrequency: 'monthly',
              priority: 0.6,
              images: post.image ? [post.image] : undefined
            })
          );
        }
        if (page * 100 >= count) break;
        page += 1;
      }
    }
  } catch {}

  // Policy pages. Region-scoped like blog posts; submitted per locale only
  // for policies published in that locale.
  try {
    for (const locale of sitemapLocales) {
      const policies = await listPolicies({ countryCode: locale });
      for (const policy of policies) {
        if (policy.status && policy.status !== 'published') continue;
        entries.push(
          ...buildEntry({
            baseUrl,
            locales: [locale],
            path: `/policies/${policy.slug}`,
            lastModified: toDate(policy.published_at),
            changeFrequency: 'monthly',
            priority: 0.4
          })
        );
      }
    }
  } catch {}

  return entries;
}
