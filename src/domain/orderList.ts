import type { Order } from '../types';
import { parseOrderDate } from './dates';

export type SortDir = 'oldest' | 'newest';

/** Orders by placed time; undated orders go last either way. Does not mutate. */
export function sortOrders(orders: Order[], dir: SortDir): Order[] {
  const time = (o: Order) => parseOrderDate(o.order_date)?.getTime();
  return [...orders].sort((a, b) => {
    const ta = time(a);
    const tb = time(b);
    if (ta == null && tb == null) return 0;
    if (ta == null) return 1;
    if (tb == null) return -1;
    return dir === 'oldest' ? ta - tb : tb - ta;
  });
}

/** Case-insensitive match on order ID, product names, notes, bell name and address. */
export function matchesOrderSearch(order: Order, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const a = order.delivery_address;
  const haystack = [
    order.order_id,
    order.coupon_code,
    a?.bell_name,
    a?.street,
    a?.city,
    a?.zipcode,
    ...order.items.flatMap((item) => [item.product_name, item.instructions]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word.replace(/^#/, '')));
}
