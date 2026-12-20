/**
 * Order dates arrive as server text: "2026-12-20 14:32:05", ISO with or without an offset, or
 * anything `Date` can read. A time with no offset is read as local shop time.
 */
const ISO_LIKE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/;

export function parseOrderDate(raw: string | null | undefined): Date | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;

  const match = trimmed.match(ISO_LIKE);
  if (match) {
    const [, y, mo, d, h = '0', mi = '0', s = '0', zone] = match;
    const date = zone
      ? new Date(`${y}-${mo}-${d}T${h.padStart(2, '0')}:${mi}:${s.padStart(2, '0')}${zone === 'Z' ? 'Z' : zone}`)
      : new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const dayYearFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** "Today, 14:32", "Yesterday, 09:10", "12 Dec, 14:32", or the raw text if unreadable. */
export function formatOrderDate(raw: string | null | undefined, now: Date = new Date()): string {
  const date = parseOrderDate(raw);
  if (!date) return raw?.trim() || 'Unknown date';
  const time = timeFmt.format(date);
  if (sameDay(date, now)) return `Today, ${time}`;
  if (sameDay(date, addDays(now, -1))) return `Yesterday, ${time}`;
  const day = date.getFullYear() === now.getFullYear() ? dayFmt.format(date) : dayYearFmt.format(date);
  return `${day}, ${time}`;
}

/** Minutes since the order was placed, or null when the date is unreadable or in the future. */
export function minutesSince(raw: string | null | undefined, now: Date = new Date()): number | null {
  const date = parseOrderDate(raw);
  if (!date) return null;
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  return minutes < 0 ? null : minutes;
}

/** "just now", "4 min", "2 h 5 min", "3 d". */
export function formatAge(minutes: number): string {
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
  }
  return `${Math.floor(minutes / (24 * 60))} d`;
}
