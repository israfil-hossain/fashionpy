import { describe, expect, test } from 'vitest';

import {
  formatCalendarDate,
  formatLocalizedDate,
  formatRelativeDate,
  parseDate
} from '../date';

describe('date helpers', () => {
  test('treats empty and invalid values as missing instead of throwing', () => {
    expect(parseDate('')).toBeNull();
    expect(parseDate(null)).toBeNull();
    expect(parseDate(undefined)).toBeNull();
    expect(parseDate('not-a-date')).toBeNull();
    expect(parseDate(Number.NaN)).toBeNull();
  });

  test('relative formatting returns an empty string for invalid values', () => {
    expect(() => formatRelativeDate('', { addSuffix: true })).not.toThrow();
    expect(formatRelativeDate('', { addSuffix: true })).toBe('');
    expect(formatRelativeDate('not-a-date', { addSuffix: true })).toBe('');
  });

  test('calendar and localized formatting return an empty string for invalid values', () => {
    expect(formatCalendarDate(undefined, 'yyyy-MM-dd')).toBe('');
    expect(formatCalendarDate('not-a-date', 'yyyy-MM-dd')).toBe('');
    expect(formatLocalizedDate('not-a-date')).toBe('');
  });

  test('still formats valid values', () => {
    expect(formatCalendarDate('2026-01-02T03:04:05.000Z', 'yyyy-MM-dd')).toBe(
      '2026-01-02'
    );
    expect(formatRelativeDate('2026-01-02T03:04:05.000Z')).not.toBe('');
    expect(formatLocalizedDate('2026-01-02T03:04:05.000Z')).not.toBe('');
  });
});
