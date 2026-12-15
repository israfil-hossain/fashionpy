import { HttpTypes } from '@medusajs/types';

import { getProductPrice } from '@/lib/helpers/get-product-price';

export const stripHtml = (html: string | null | undefined, maxLength = 155): string => {
  const text = (html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
};

export type Faq = { question: string; answer: string };

export const faqJsonLd = (faqs: Faq[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map(faq => ({
    '@type': 'Question',
    name: faq.question,
    acceptedAnswer: { '@type': 'Answer', text: faq.answer }
  }))
});

export const breadcrumbJsonLd = (
  items: { label: string; path: string }[],
  baseUrl: string,
  locale: string
) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: item.label,
    item: `${baseUrl}/${locale}${item.path}`
  }))
});

export const productJsonLd = ({
  product,
  locale,
  baseUrl,
  sellerName,
  inStock,
  winnerPrice
}: {
  product: HttpTypes.StoreProduct;
  locale: string;
  baseUrl: string;
  sellerName?: string | null;
  inStock?: boolean;
  /** Buybox winner numeric amount (minor units already converted by caller helper). */
  winnerPrice?: { amount: number; currencyCode: string } | null;
}) => {
  const { cheapestPrice } = getProductPrice({ product });
  const amount = winnerPrice?.amount ?? cheapestPrice?.calculated_price_number;
  const currencyCode = (winnerPrice?.currencyCode || cheapestPrice?.currency_code || 'bdt').toUpperCase();
  const images = (product.images ?? []).map(image => image.url).filter(Boolean);
  const category = product.categories?.[0];

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: stripHtml(product.description, 500) || product.title,
    image: images.length ? images : product.thumbnail ? [product.thumbnail] : undefined,
    sku: product.variants?.[0]?.sku || undefined,
    category: category?.name,
    brand: sellerName
      ? { '@type': 'Brand', name: sellerName }
      : product.collection
        ? { '@type': 'Brand', name: product.collection.title }
        : undefined,
    offers: amount
      ? {
          '@type': 'Offer',
          url: `${baseUrl}/${locale}/products/${product.handle}`,
          priceCurrency: currencyCode,
          price: amount,
          availability:
            inStock === undefined
              ? undefined
              : inStock
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
          itemCondition: 'https://schema.org/NewCondition',
          seller: sellerName ? { '@type': 'Organization', name: sellerName } : undefined
        }
      : undefined
  };
};

export const organizationJsonLd = ({
  baseUrl,
  locale,
  siteName
}: {
  baseUrl: string;
  locale: string;
  siteName: string;
}) => {
  const sameAs = (process.env.NEXT_PUBLIC_SOCIAL_URLS || '')
    .split(',')
    .map(url => url.trim())
    .filter(Boolean);
  const phone = process.env.NEXT_PUBLIC_SUPPORT_PHONE;

  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: siteName,
    url: `${baseUrl}/${locale}`,
    logo: `${baseUrl}/f_logo.svg`,
    ...(sameAs.length ? { sameAs } : {}),
    ...(phone
      ? {
          contactPoint: {
            '@type': 'ContactPoint',
            telephone: phone,
            contactType: 'customer support',
            areaServed: 'BD',
            availableLanguage: ['en', 'bn']
          }
        }
      : {})
  };
};
