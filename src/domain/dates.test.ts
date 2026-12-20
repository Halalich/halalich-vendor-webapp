import { describe, expect, it } from 'vitest';
import { formatAge, formatOrderDate, minutesSince, parseOrderDate } from './dates';

const now = new Date(2026, 11, 20, 15, 0, 0);

describe('parseOrderDate', () => {
  it('reads server text without an offset as local time', () => {
    const d = parseOrderDate('2026-12-20 14:32:05');
    expect(d?.getHours()).toBe(14);
    expect(d?.getMinutes()).toBe(32);
  });

  it('reads ISO with an offset', () => {
    expect(parseOrderDate('2026-12-20T13:00:00Z')?.toISOString()).toBe('2026-12-20T13:00:00.000Z');
  });

  it('reads a bare date', () => {
    expect(parseOrderDate('2026-12-01')?.getDate()).toBe(1);
  });

  it('returns null for empty or unreadable text', () => {
    expect(parseOrderDate('')).toBeNull();
    expect(parseOrderDate(undefined)).toBeNull();
    expect(parseOrderDate('not a date')).toBeNull();
  });
});

describe('formatOrderDate', () => {
  it('says today and yesterday', () => {
    expect(formatOrderDate('2026-12-20 09:05:00', now)).toBe('Today, 09:05');
    expect(formatOrderDate('2026-12-19 23:10:00', now)).toBe('Yesterday, 23:10');
  });

  it('shows the day for older dates and the year for other years', () => {
    expect(formatOrderDate('2026-12-02 08:00:00', now)).toBe('2 Dec, 08:00');
    expect(formatOrderDate('2025-03-14 08:00:00', now)).toBe('14 Mar 2025, 08:00');
  });

  it('falls back to the raw text', () => {
    expect(formatOrderDate('soon', now)).toBe('soon');
    expect(formatOrderDate('', now)).toBe('Unknown date');
  });
});

describe('order age', () => {
  it('counts whole minutes', () => {
    expect(minutesSince('2026-12-20 14:55:30', now)).toBe(4);
    expect(minutesSince('2026-12-20 16:00:00', now)).toBeNull();
    expect(minutesSince('', now)).toBeNull();
  });

  it('formats ages', () => {
    expect(formatAge(0)).toBe('just now');
    expect(formatAge(4)).toBe('4 min');
    expect(formatAge(60)).toBe('1 h');
    expect(formatAge(125)).toBe('2 h 5 min');
    expect(formatAge(3 * 24 * 60 + 5)).toBe('3 d');
  });
});
