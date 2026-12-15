import { ProductArc } from '@/components/sections/ProductArc/ProductArc';

export const ShoeArc = async ({
  locale,
  categoryId
}: {
  locale?: string;
  categoryId?: string;
}) => ProductArc({ kind: 'shoes', locale, categoryId });
