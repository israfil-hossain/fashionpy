import { describe, expect, test } from 'vitest';

import {
  CATEGORY_IMAGE_FALLBACK,
  getStaticCategoryImage,
  isKnownStaticCategoryImage
} from '../category-image';

describe('category image helpers', () => {
  test('uses shipped static files for known category handles', () => {
    expect(getStaticCategoryImage('sneakers')).toBe('/images/categories/sneakers.png');
    expect(isKnownStaticCategoryImage('/images/categories/sneakers.png')).toBe(true);
  });

  test('falls back instead of requesting a missing static file', () => {
    expect(getStaticCategoryImage('men')).toBe(CATEGORY_IMAGE_FALLBACK);
    expect(isKnownStaticCategoryImage('/images/categories/men.png')).toBe(false);
  });

  test('treats remote media as usable', () => {
    expect(isKnownStaticCategoryImage('https://cdn.example.com/men.png')).toBe(true);
  });
});
