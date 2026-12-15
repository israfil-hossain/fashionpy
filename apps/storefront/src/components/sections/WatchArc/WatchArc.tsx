import { ProductArc } from '@/components/sections/ProductArc/ProductArc';

export const WatchArc = async ({
  locale,
  categoryId
}: {
  locale?: string;
  categoryId?: string;
}) => ProductArc({ kind: 'watch', locale, categoryId });
