import { describe, expect, it } from 'vitest';
import type { Order } from '../types';
import { matchesOrderSearch, sortOrders } from './orderList';

function order(id: string, date: string | undefined, extra: Partial<Order> = {}): Order {
  return {
    order_id: id,
    order_date: date,
    items: [],
    order_status: 'accepted',
    total_price: 0,
    cart_total: 0,
    vendor_cart_total: 0,
    discounted_cart_total: 0,
    delivery_fee: 0,
    small_order_fee: 0,
    ...extra,
  };
}

describe('sortOrders', () => {
  const list = [order('b', '2026-12-20 10:00:00'), order('x', undefined), order('a', '2026-12-19 10:00:00')];

  it('sorts both ways with undated last', () => {
    expect(sortOrders(list, 'oldest').map((o) => o.order_id)).toEqual(['a', 'b', 'x']);
    expect(sortOrders(list, 'newest').map((o) => o.order_id)).toEqual(['b', 'a', 'x']);
    expect(list.map((o) => o.order_id)).toEqual(['b', 'x', 'a']);
  });
});

describe('matchesOrderSearch', () => {
  const o = order('-Nabc123XYZ', '2026-12-20 10:00:00', {
    delivery_address: { bell_name: 'Yilmaz', street: 'Hauptstr. 5' },
    items: [{ product_name: 'Lamb chops', quantity: 1, price_per_unit: '1', vendor_price: '1', instructions: 'thin cut' }],
  });

  it('matches id with or without #, products, notes and address', () => {
    expect(matchesOrderSearch(o, '#123xyz')).toBe(true);
    expect(matchesOrderSearch(o, 'lamb')).toBe(true);
    expect(matchesOrderSearch(o, 'thin')).toBe(true);
    expect(matchesOrderSearch(o, 'yilmaz haupt')).toBe(true);
    expect(matchesOrderSearch(o, 'beef')).toBe(false);
    expect(matchesOrderSearch(o, '  ')).toBe(true);
  });
});
