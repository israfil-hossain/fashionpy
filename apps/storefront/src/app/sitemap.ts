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
  const baseUrl = getBaseUrl().replace(/\/$/, '');

  let locales: string[] = [];
  try {
    locales = getStorefrontLocales(await listRegions());
  } catch {
    locales = [];
  }
  if (!locales.length) {
    locales = [process.env.NEXT_PUBLIC_DEFAULT_REGION || 'bd'];
  }
  const primaryLocale = locales[0];

  const entries: SitemapEntry[] = [];

  for (const path of ['', '/categories', '/blog', '/policies']) {
    entries.push(
      ...buildEntry({
        baseUrl,
        locales,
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
            locales,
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
          locales,
          path: `/categories/${category.handle}`,
          changeFrequency: 'weekly',
          priority: 0.8
        })
      );
    }
  } catch {}

  // Collections.
  try {
    const { collections } = await listCollections({ limit: '100' });
    for (const collection of collections) {
      if (!collection.handle) continue;
      entries.push(
        ...buildEntry({
          baseUrl,
          locales,
          path: `/collections/${collection.handle}`,
          lastModified: toDate(collection.updated_at),
          changeFrequency: 'weekly',
          priority: 0.7
        })
      );
    }
  } catch {}

  // Blog posts.
  try {
    let page = 1;
    let guard = 0;
    while (guard < 50) {
      guard += 1;
      const { blog_posts, count } = await listBlogPosts({
        countryCode: primaryLocale,
        page,
        limit: 100
      });
      for (const post of blog_posts) {
        entries.push(
          ...buildEntry({
            baseUrl,
            locales,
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
  } catch {}

  // Policy pages.
  try {
    const policies = await listPolicies({ countryCode: primaryLocale });
    for (const policy of policies) {
      if (policy.status && policy.status !== 'published') continue;
      entries.push(
        ...buildEntry({
          baseUrl,
          locales,
          path: `/policies/${policy.slug}`,
          lastModified: toDate(policy.published_at),
          changeFrequency: 'monthly',
          priority: 0.4
        })
      );
    }
  } catch {}

  return entries;
}
