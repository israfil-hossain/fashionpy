import {
  format as formatCalendar,
  formatDistanceToNow,
  type FormatDistanceToNowOptions
} from 'date-fns';

type DateInput = string | number | Date | null | undefined;

export const parseDate = (value: DateInput): Date | null => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatRelativeDate = (
  value: DateInput,
  options?: FormatDistanceToNowOptions
) => {
  const date = parseDate(value);
  return date ? formatDistanceToNow(date, options) : '';
};

export const formatCalendarDate = (value: DateInput, pattern: string) => {
  const date = parseDate(value);
  return date ? formatCalendar(date, pattern) : '';
};

export const formatLocalizedDate = (
  value: DateInput,
  options?: Intl.DateTimeFormatOptions
) => {
  const date = parseDate(value);
  return date ? date.toLocaleDateString(undefined, options) : '';
};
