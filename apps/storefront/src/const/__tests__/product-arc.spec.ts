import { describe, expect, test } from 'vitest';

import {
  getProductArcKind,
  isProductArcCategory,
  resolveProductArcCategories,
  type ProductArcCategoryNode
} from '../product-arc';

const category = (
  overrides: Partial<ProductArcCategoryNode> & Pick<ProductArcCategoryNode, 'id' | 'handle' | 'name'>
): ProductArcCategoryNode => ({
  is_active: true,
  ...overrides
});

describe('product arc categories', () => {
  test('matches legacy shoes/watch handles without any flag', () => {
    const shoes = category({ id: 'c1', handle: 'shoes', name: 'Shoes' });
    const watch = category({ id: 'c2', handle: 'men-watches', name: 'Men Watches' });

    expect(isProductArcCategory(shoes, 'shoes')).toBe(true);
    expect(isProductArcCategory(shoes, 'watch')).toBe(false);
    expect(isProductArcCategory(watch, 'watch')).toBe(true);
    expect(isProductArcCategory(watch, 'shoes')).toBe(false);
  });

  test('explicit admin flag wins over legacy matching (can deactivate)', () => {
    const shoes = category({
      id: 'c1',
      handle: 'shoes',
      name: 'Shoes',
      metadata: { show_in_shoes_arc: false }
    });
    const heels = category({
      id: 'c2',
      handle: 'heels',
      name: 'Heels',
      metadata: { show_in_shoes_arc: 'true' }
    });

    expect(isProductArcCategory(shoes, 'shoes')).toBe(false);
    expect(isProductArcCategory(heels, 'shoes')).toBe(true);
  });

  test('resolves only active flagged categories, rank ordered', () => {
    const resolved = resolveProductArcCategories(
      [
        category({ id: 'b', handle: 'sneakers', name: 'Sneakers', rank: 2 }),
        category({ id: 'a', handle: 'heels', name: 'Heels', rank: 1, metadata: { show_in_shoes_arc: true } }),
        category({ id: 'off', handle: 'boots', name: 'Boots', is_active: false, metadata: { show_in_shoes_arc: true } })
      ],
      'shoes'
    );

    expect(resolved.map(entry => entry.id)).toEqual(['a', 'b']);
  });

  test('resolves the arc kind from a category and its ancestors', () => {
    const parent = category({ id: 'p', handle: 'watches', name: 'Watches' });
    const child = category({ id: 'c', handle: 'luxury', name: 'Luxury', parent_category_id: 'p' });

    expect(getProductArcKind(child, [parent, child])).toBe('watch');
    expect(getProductArcKind(parent, [parent, child])).toBe('watch');
    expect(getProductArcKind(category({ id: 'x', handle: 'hats', name: 'Hats' }), [])).toBeNull();
  });
});
