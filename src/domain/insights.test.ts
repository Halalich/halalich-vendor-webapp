import { describe, expect, it } from 'vitest';
import type { Category, Order } from '../types';
import { computeInsights, percentChange, rangeFor } from './insights';
import { ordersToCsv } from './csv';

const now = new Date(2026, 11, 20, 15, 0, 0); // Sun 20 Dec 2026

function order(partial: Partial<Order> & { order_id: string }): Order {
  return {
    items: [],
    order_status: 'delivered',
    total_price: 0,
    cart_total: 0,
    vendor_cart_total: 0,
    discounted_cart_total: 0,
    delivery_fee: 0,
    small_order_fee: 0,
    ...partial,
  };
}

const categories: Category[] = [
  {
    cat_id: 'c1',
    cat_name: 'Meat',
    products: [
      {
        product_id: 'p1',
        product_name: 'Lamb',
        product_description: '',
        product_price: 10,
        product_qty: 5,
        product_is_per_kg: true,
        category_id: 'c1',
      },
    ],
  },
];

const orders: Order[] = [
  order({
    order_id: 'a',
    order_date: '2026-12-20 10:15:00',
    vendor_cart_total: 30,
    is_pickup: 'true',
    items: [
      { product_name: 'Lamb', quantity: 2, price_per_unit: '12', vendor_price: '10' },
      { product_name: 'Whole chicken', quantity: 1, price_per_unit: '9', vendor_price: '8' },
    ],
  }),
  order({
    order_id: 'b',
    order_date: '2026-12-18 18:40:00',
    vendor_cart_total: 0,
    cart_total: 20,
    items: [{ product_name: 'lamb', quantity: 1, price_per_unit: '12', vendor_price: '10' }],
  }),
  order({ order_id: 'c', order_date: '2026-12-19 11:00:00', order_status: 'cancelled', vendor_cart_total: 99 }),
  order({ order_id: 'd', order_date: '2026-12-20 12:00:00', order_status: 'accepted', vendor_cart_total: 50 }),
  order({ order_id: 'e', order_date: '2026-12-10 09:00:00', vendor_cart_total: 40 }), // previous 7 days
  order({ order_id: 'f', order_date: '', vendor_cart_total: 5 }),
];

describe('rangeFor', () => {
  it('builds rolling windows that end tomorrow', () => {
    const { current, previous } = rangeFor('7d', now);
    expect(current.start).toEqual(new Date(2026, 11, 14));
    expect(current.end).toEqual(new Date(2026, 11, 21));
    expect(previous).toEqual({ start: new Date(2026, 11, 7), end: new Date(2026, 11, 14) });
  });

  it('compares month-to-date with the same days last month', () => {
    const { current, previous } = rangeFor('month', now);
    expect(current.start).toEqual(new Date(2026, 11, 1));
    expect(previous).toEqual({ start: new Date(2026, 10, 1), end: new Date(2026, 10, 21) });
  });

  it('clamps a short previous month', () => {
    const { previous } = rangeFor('month', new Date(2027, 2, 31));
    expect(previous?.end).toEqual(new Date(2027, 2, 1));
  });

  it('has no comparison for all time', () => {
    expect(rangeFor('all', now).previous).toBeNull();
  });
});

describe('computeInsights', () => {
  const insights = computeInsights(orders, categories, '7d', now);

  it('totals delivered orders with the cart_total fallback', () => {
    expect(insights.totals).toEqual({ revenue: 50, orders: 2, averageOrder: 25 });
    expect(insights.previous).toEqual({ revenue: 40, orders: 1, averageOrder: 40 });
  });

  it('counts cancelled and open orders apart', () => {
    expect(insights.cancelled).toBe(1);
    expect(insights.cancelRate).toBeCloseTo(33.33, 1);
    expect(insights.open).toBe(1);
    expect(insights.undated).toBe(1);
  });

  it('fills a bucket for every day in the range', () => {
    expect(insights.granularity).toBe('day');
    expect(insights.series).toHaveLength(7);
    expect(insights.series.at(-1)).toMatchObject({ key: '2026-12-20', revenue: 30, orders: 1 });
    expect(insights.series.find((p) => p.key === '2026-12-19')?.revenue).toBe(0);
    expect(insights.bestBucket?.key).toBe('2026-12-20');
  });

  it('tracks arrival hours and weekdays, leaving out cancelled orders', () => {
    expect(insights.byHour[10]).toBe(1);
    expect(insights.byHour[18]).toBe(1);
    expect(insights.byHour[12]).toBe(1); // the accepted order
    expect(insights.byHour[11]).toBe(0); // cancelled
    expect(insights.byWeekday[6]).toBe(2); // Sunday
  });

  it('merges product names case-insensitively and keeps units', () => {
    expect(insights.products[0]).toMatchObject({ name: 'Lamb', quantity: 3, revenue: 30, orders: 2, perPiece: false });
    expect(insights.products[1]).toMatchObject({ name: 'Whole chicken', perPiece: true });
  });

  it('splits pickup and delivery', () => {
    expect(insights.split.pickup).toEqual({ orders: 1, revenue: 30 });
    expect(insights.split.delivery).toEqual({ orders: 1, revenue: 20 });
  });

  it('groups by month over long ranges', () => {
    const all = computeInsights(
      [...orders, order({ order_id: 'old', order_date: '2026-01-05 10:00:00', vendor_cart_total: 7 })],
      categories,
      'all',
      now,
    );
    expect(all.granularity).toBe('month');
    expect(all.series).toHaveLength(12);
    expect(all.series[0]).toMatchObject({ key: '2026-01', revenue: 7 });
    expect(all.previous).toBeNull();
  });
});

describe('percentChange', () => {
  it('handles zero and missing baselines', () => {
    expect(percentChange(50, 40)).toBe(25);
    expect(percentChange(0, 0)).toBe(0);
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(5, null)).toBeNull();
  });
});

describe('ordersToCsv', () => {
  it('writes German-Excel friendly rows', () => {
    const csv = ordersToCsv([
      order({
        order_id: 'x1',
        order_date: '2026-12-20 10:15:00',
        vendor_cart_total: 12.5,
        total_price: 15,
        coupon_code: 'A;B',
        items: [{ product_name: 'Lamb "best"', quantity: 2, price_per_unit: '1', vendor_price: '1' }],
      }),
    ]);
    expect(csv.startsWith('\uFEFFOrder ID;Date;')).toBe(true);
    expect(csv).toContain('x1;2026-12-20 10:15;delivered;Delivery;"2 x Lamb ""best""";12,50;15,00;;"A;B"');
  });
});
