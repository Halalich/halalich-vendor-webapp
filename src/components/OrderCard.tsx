import { formatEuro } from '../domain/price';
import { isPickup } from '../domain/text';
import { vendorOrderTotal } from '../domain/orders';
import { formatAge, formatOrderDate, minutesSince } from '../domain/dates';
import type { Order } from '../types';
import { StatusChip } from './StatusChip';
import { Icon } from './ui/Icon';

/** Pending orders older than these many minutes turn amber, then red. */
export const AGE_WARN_MIN = 5;
export const AGE_LATE_MIN = 10;

export function OrderAge({ order, now }: { order: Order; now: Date }) {
  const minutes = minutesSince(order.order_date, now);
  if (minutes == null) return null;
  const tone =
    minutes >= AGE_LATE_MIN
      ? 'bg-danger/10 text-danger'
      : minutes >= AGE_WARN_MIN
        ? 'bg-amber-50 text-amber-700'
        : 'bg-page text-muted';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular ${tone}`}>
      <Icon name="clock" className="h-3.5 w-3.5" />
      {minutes < 1 ? 'Just now' : `Waiting ${formatAge(minutes)}`}
    </span>
  );
}

export function OrderCard({
  order,
  onClick,
  now,
  showAge,
}: {
  order: Order;
  onClick: () => void;
  now: Date;
  /** Show the "Waiting 4 min" timer (pending orders). */
  showAge?: boolean;
}) {
  const pickup = isPickup(order.is_pickup);
  const itemCount = order.items.length;
  const fresh = showAge && (minutesSince(order.order_date, now) ?? 99) < 1;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group w-full text-left rounded-2xl bg-white p-4 shadow-sm border border-slate-100 hover:border-brand/40 hover:shadow-md transition animate-pop-in ${
        fresh ? 'animate-pulse-ring' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">#{order.order_id.slice(-8)}</p>
          <p className="mt-0.5 text-xs text-muted">{formatOrderDate(order.order_date, now)}</p>
        </div>
        {showAge ? <OrderAge order={order} now={now} /> : <StatusChip status={order.order_status} />}
      </div>
      <p className="mt-3 text-sm text-ink line-clamp-2">
        {order.items.map((item) => `${item.quantity}× ${item.product_name}`).join(', ') || 'No items'}
      </p>
      {order.scheduled_pickup_time && (
        <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
          <Icon name="clock" className="h-3.5 w-3.5" />
          Scheduled {order.scheduled_pickup_time}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Icon name={pickup ? 'bag' : 'truck'} className="h-4 w-4" />
          {pickup ? 'Pickup' : 'Delivery'} · {itemCount} item{itemCount === 1 ? '' : 's'}
        </span>
        <span className="font-semibold text-brand tabular">{formatEuro(vendorOrderTotal(order))}</span>
      </div>
    </button>
  );
}
