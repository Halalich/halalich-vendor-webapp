import type { Category, Order } from '../types';
import { addDays, parseOrderDate, startOfDay } from './dates';
import { vendorRevenue } from './earnings';
import { orderItemIsPerPiece, vendorLineTotal } from './orders';
import { isPickup } from './text';

export type RangeId = '7d' | '30d' | '90d' | 'month' | 'lastMonth' | 'year' | 'all';

export const RANGE_OPTIONS: { id: RangeId; label: string; previousLabel: string }[] = [
  { id: '7d', label: '7 days', previousLabel: 'previous 7 days' },
  { id: '30d', label: '30 days', previousLabel: 'previous 30 days' },
  { id: '90d', label: '90 days', previousLabel: 'previous 90 days' },
  { id: 'month', label: 'This month', previousLabel: 'same days last month' },
  { id: 'lastMonth', label: 'Last month', previousLabel: 'the month before' },
  { id: 'year', label: 'This year', previousLabel: 'same days last year' },
  { id: 'all', label: 'All time', previousLabel: '' },
];

/** Half-open window [start, end). A null start means "from the first order". */
export interface DateRange {
  start: Date | null;
  end: Date;
}

function monthStart(year: number, month: number): Date {
  return new Date(year, month, 1);
}

/** Same day-of-month in another month, clamped to that month's length, as an exclusive end. */
function sameSpanEnd(otherMonthStart: Date, daysIntoSpan: number, otherMonthEnd: Date): Date {
  const end = addDays(otherMonthStart, daysIntoSpan);
  return end < otherMonthEnd ? end : otherMonthEnd;
}

export function rangeFor(id: RangeId, now: Date = new Date()): { current: DateRange; previous: DateRange | null } {
  const tomorrow = addDays(startOfDay(now), 1);
  const y = now.getFullYear();
  const m = now.getMonth();

  const rolling = (days: number) => {
    const start = addDays(tomorrow, -days);
    return { current: { start, end: tomorrow }, previous: { start: addDays(start, -days), end: start } };
  };

  switch (id) {
    case '7d':
      return rolling(7);
    case '30d':
      return rolling(30);
    case '90d':
      return rolling(90);
    case 'month': {
      const start = monthStart(y, m);
      const prevStart = monthStart(y, m - 1);
      return {
        current: { start, end: tomorrow },
        previous: { start: prevStart, end: sameSpanEnd(prevStart, now.getDate(), start) },
      };
    }
    case 'lastMonth': {
      const start = monthStart(y, m - 1);
      const end = monthStart(y, m);
      return { current: { start, end }, previous: { start: monthStart(y, m - 2), end: start } };
    }
    case 'year': {
      const start = new Date(y, 0, 1);
      const prevStart = new Date(y - 1, 0, 1);
      const prevEnd = new Date(y - 1, m, now.getDate() + 1);
      return { current: { start, end: tomorrow }, previous: { start: prevStart, end: prevEnd < start ? prevEnd : start } };
    }
    case 'all':
    default:
      return { current: { start: null, end: tomorrow }, previous: null };
  }
}

function inRange(date: Date, range: DateRange): boolean {
  return (range.start == null || date >= range.start) && date < range.end;
}

export interface SeriesPoint {
  key: string;
  label: string;
  /** Long label for tooltips and the table view. */
  fullLabel: string;
  revenue: number;
  orders: number;
}

export interface ProductStat {
  name: string;
  quantity: number;
  revenue: number;
  orders: number;
  perPiece: boolean;
}

export interface PeriodTotals {
  revenue: number;
  orders: number;
  averageOrder: number;
}

export interface Insights {
  totals: PeriodTotals;
  previous: PeriodTotals | null;
  cancelled: number;
  /** Cancelled share of finished orders (delivered + cancelled), 0–100. */
  cancelRate: number;
  /** Orders still being worked on (placed in this range). */
  open: number;
  granularity: 'day' | 'month';
  series: SeriesPoint[];
  bestBucket: SeriesPoint | null;
  /** Orders placed per hour of day, 0–23 (cancelled orders left out). */
  byHour: number[];
  /** Orders placed per weekday, Monday first (cancelled orders left out). */
  byWeekday: number[];
  products: ProductStat[];
  split: {
    pickup: { orders: number; revenue: number };
    delivery: { orders: number; revenue: number };
  };
  /** Delivered orders with no readable date: counted nowhere in this view. */
  undated: number;
}

const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

const dayLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const dayFull = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' });
const monthFull = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });

function totalsOf(revenue: number, orders: number): PeriodTotals {
  return { revenue, orders, averageOrder: orders === 0 ? 0 : revenue / orders };
}

interface DatedOrder {
  order: Order;
  date: Date;
}

export function computeInsights(
  orders: Order[],
  categories: Category[],
  rangeId: RangeId,
  now: Date = new Date(),
): Insights {
  const { current, previous } = rangeFor(rangeId, now);

  const dated: DatedOrder[] = [];
  let undated = 0;
  for (const order of orders) {
    const date = parseOrderDate(order.order_date);
    if (date) dated.push({ order, date });
    else if (order.order_status === 'delivered') undated += 1;
  }

  const start =
    current.start ??
    (dated.length === 0
      ? startOfDay(now)
      : startOfDay(dated.reduce((min, d) => (d.date < min ? d.date : min), dated[0].date)));
  const range: DateRange = { start, end: current.end };
  const spanDays = Math.round((range.end.getTime() - start.getTime()) / 86_400_000);
  const granularity: 'day' | 'month' = spanDays > 92 ? 'month' : 'day';

  // Buckets cover the whole range so quiet days show as zero, not as a gap.
  const series: SeriesPoint[] = [];
  const bucketIndex = new Map<string, number>();
  if (granularity === 'day') {
    for (let d = start; d < range.end; d = addDays(d, 1)) {
      bucketIndex.set(dayKey(d), series.length);
      series.push({ key: dayKey(d), label: dayLabel.format(d), fullLabel: dayFull.format(d), revenue: 0, orders: 0 });
    }
  } else {
    for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d < range.end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      bucketIndex.set(monthKey(d), series.length);
      series.push({ key: monthKey(d), label: monthLabel.format(d), fullLabel: monthFull.format(d), revenue: 0, orders: 0 });
    }
  }

  let revenue = 0;
  let delivered = 0;
  let cancelled = 0;
  let open = 0;
  let prevRevenue = 0;
  let prevOrders = 0;
  const byHour = new Array<number>(24).fill(0);
  const byWeekday = new Array<number>(7).fill(0);
  const products = new Map<string, ProductStat>();
  const split = { pickup: { orders: 0, revenue: 0 }, delivery: { orders: 0, revenue: 0 } };

  for (const { order, date } of dated) {
    const status = order.order_status;
    if (previous && status === 'delivered' && inRange(date, previous)) {
      prevRevenue += vendorRevenue(order);
      prevOrders += 1;
    }
    if (!inRange(date, range)) continue;

    if (status === 'cancelled') {
      cancelled += 1;
      continue;
    }
    byHour[date.getHours()] += 1;
    byWeekday[(date.getDay() + 6) % 7] += 1;
    if (status !== 'delivered') {
      open += 1;
      continue;
    }

    const amount = vendorRevenue(order);
    revenue += amount;
    delivered += 1;
    const bucket = bucketIndex.get(granularity === 'day' ? dayKey(date) : monthKey(date));
    if (bucket != null) {
      series[bucket].revenue += amount;
      series[bucket].orders += 1;
    }
    const side = isPickup(order.is_pickup) ? split.pickup : split.delivery;
    side.orders += 1;
    side.revenue += amount;

    const seenInOrder = new Set<string>();
    for (const item of order.items) {
      const name = item.product_name.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      let stat = products.get(key);
      if (!stat) {
        stat = { name, quantity: 0, revenue: 0, orders: 0, perPiece: orderItemIsPerPiece(item, categories) };
        products.set(key, stat);
      }
      stat.quantity += item.quantity;
      stat.revenue += vendorLineTotal(item);
      if (!seenInOrder.has(key)) {
        stat.orders += 1;
        seenInOrder.add(key);
      }
    }
  }

  const bestBucket = series.reduce<SeriesPoint | null>(
    (best, point) => (point.revenue > 0 && (!best || point.revenue > best.revenue) ? point : best),
    null,
  );
  const finished = delivered + cancelled;

  return {
    totals: totalsOf(revenue, delivered),
    previous: previous ? totalsOf(prevRevenue, prevOrders) : null,
    cancelled,
    cancelRate: finished === 0 ? 0 : (cancelled / finished) * 100,
    open,
    granularity,
    series,
    bestBucket,
    byHour,
    byWeekday,
    products: [...products.values()].sort((a, b) => b.revenue - a.revenue),
    split,
    undated,
  };
}

/** Percent change from `previous` to `current`; null when there is nothing to compare with. */
export function percentChange(current: number, previous: number | undefined | null): number | null {
  if (previous == null) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}
