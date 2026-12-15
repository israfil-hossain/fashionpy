import type { ProductArcVariant } from '@/types/product-arc';

export type ProductOptionGroup = { key: string; title: string; values: string[] };

export const optionTitleOf = (
  option: { option?: { title?: string | null } | null } | null | undefined
): string => (option?.option?.title || 'option').toLowerCase();

export const buildOptionGroups = (variants?: ProductArcVariant[] | null): ProductOptionGroup[] => {
  const groups = new Map<string, ProductOptionGroup>();

  for (const variant of variants ?? []) {
    for (const option of variant.options ?? []) {
      const key = optionTitleOf(option);
      const group = groups.get(key) ?? {
        key,
        title: option.option?.title || 'Option',
        values: []
      };
      if (option.value && !group.values.includes(option.value)) {
        group.values.push(option.value);
      }
      groups.set(key, group);
    }
  }

  return [...groups.values()].filter(group => group.values.length > 0);
};

export const SIZE_OPTION_PATTERN = /size|eu|uk|us/;

export const isSizeGroup = (group: ProductOptionGroup): boolean =>
  SIZE_OPTION_PATTERN.test(group.key);

/** Resolve the variant matching every selected option, falling back to the first variant. */
export const findVariantForSelection = (
  variants: ProductArcVariant[] | undefined,
  selectedValues: Record<string, string>
): ProductArcVariant | undefined =>
  variants?.find(variant =>
    (variant.options ?? []).every(
      option => selectedValues[optionTitleOf(option)] === option.value
    )
  ) ?? variants?.[0];

export const selectionOfVariant = (variant?: ProductArcVariant | null): Record<string, string> => {
  const selection: Record<string, string> = {};
  for (const option of variant?.options ?? []) {
    selection[optionTitleOf(option)] = option.value;
  }
  return selection;
};
