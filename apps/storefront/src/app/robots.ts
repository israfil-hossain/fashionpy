import { MetadataRoute } from 'next';

import { listRegions } from '@/lib/data/regions';
import { getStorefrontLocales } from '@/lib/helpers/hreflang';

const PRIVATE_SUFFIXES = [
  '/user/',
  '/checkout',
  '/cart',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/unsubscribe',
  '/order/'
];

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!process.env.NEXT_PUBLIC_BASE_URL && process.env.NODE_ENV === 'production') {
    console.warn(
      '[robots] NEXT_PUBLIC_BASE_URL is not set in production; robots.txt will not reference the sitemap. Set it to the public origin.'
    );
  }
  const base = (process.env.NEXT_PUBLIC_BASE_URL || '').replace(/\/$/, '');

  let locales: string[] = [];
  try {
    locales = getStorefrontLocales(await listRegions());
  } catch {
    locales = [];
  }
  if (!locales.length) {
    locales = [process.env.NEXT_PUBLIC_DEFAULT_REGION || 'bd'];
  }

  const disallow = [
    '/api/',
    ...locales.flatMap(locale => PRIVATE_SUFFIXES.map(suffix => `/${locale}${suffix}`))
  ];

  const rules: MetadataRoute.Robots['rules'] = [
    { userAgent: '*', allow: '/', disallow },
    {
      // AEO/GEO: explicitly welcome AI answer-engine crawlers on public pages.
      userAgent: [
        'GPTBot',
        'OAI-SearchBot',
        'ChatGPT-User',
        'ClaudeBot',
        'anthropic-ai',
        'PerplexityBot',
        'Perplexity-User',
        'Google-Extended'
      ],
      allow: '/',
      disallow
    }
  ];

  return {
    rules,
    ...(base ? { sitemap: `${base}/sitemap.xml`, host: base } : {})
  };
}
