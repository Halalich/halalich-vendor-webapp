import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useVendorStore } from '../store/VendorStore';
import { OrderCard } from '../components/OrderCard';
import { OrderPanel } from '../components/OrderPanel';
import { Icon, type IconName } from '../components/ui/Icon';
import { useNow } from '../hooks/useNow';
import { sortOrders } from '../domain/orderList';
import { parseOrderDate, startOfDay } from '../domain/dates';
import { vendorRevenue } from '../domain/earnings';
import { formatEuro } from '../domain/price';
import type { Order } from '../types';

function StatCard({
  label,
  value,
  to,
  icon,
  tone,
  hint,
}: {
  label: string;
  value: number;
  to: string;
  icon: IconName;
  tone: string;
  hint?: string;
}) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:gap-4 sm:p-5 transition hover:border-brand/40 hover:shadow-md"
    >
      <span className={`hidden h-11 w-11 shrink-0 sm:flex items-center justify-center rounded-xl ${tone}`}>
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">{label}</p>
        <p className="text-2xl font-semibold text-ink tabular">{value}</p>
        {hint && <p className="hidden truncate text-xs text-muted sm:block">{hint}</p>}
      </div>
      <span className="text-muted opacity-0 transition group-hover:opacity-100" aria-hidden>
        →
      </span>
    </Link>
  );
}

function greeting(now: Date): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function OrderColumn({
  title,
  icon,
  orders,
  now,
  onOpen,
  empty,
}: {
  title: string;
  icon: IconName;
  orders: Order[];
  now: Date;
  onOpen: (o: Order) => void;
  empty: string;
}) {
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 font-semibold text-ink">
        <Icon name={icon} className="h-5 w-5 text-brand" />
        {title}
        {orders.length > 0 && (
          <span className="rounded-full bg-pending px-2 text-xs font-bold text-white tabular">{orders.length}</span>
        )}
      </h2>
      <div className="grid gap-3">
        {orders.length === 0 && (
          <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-sm text-muted">
            <Icon name="inbox" className="h-5 w-5" />
            {empty}
          </div>
        )}
        {orders.map((order) => (
          <OrderCard key={order.order_id} order={order} now={now} showAge onClick={() => onOpen(order)} />
        ))}
      </div>
    </section>
  );
}

export function DashboardPage() {
  const { vendor, buckets, categories } = useVendorStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const now = useNow(30_000);

  const delivery = useMemo(() => sortOrders(buckets.pendingDelivery, 'oldest'), [buckets.pendingDelivery]);
  const pickup = useMemo(() => sortOrders(buckets.pendingPickup, 'oldest'), [buckets.pendingPickup]);
  const pending = delivery.length + pickup.length;

  const today = useMemo(() => {
    const start = startOfDay(now).getTime();
    let received = 0;
    let delivered = 0;
    let revenue = 0;
    for (const order of buckets.all) {
      const t = parseOrderDate(order.order_date)?.getTime();
      if (t == null || t < start) continue;
      if (order.order_status !== 'cancelled') received += 1;
      if (order.order_status === 'delivered') {
        delivered += 1;
        revenue += vendorRevenue(order);
      }
    }
    return { received, delivered, revenue };
  }, [buckets.all, now]);

  const selected = selectedId ? buckets.all.find((o) => o.order_id === selectedId) ?? null : null;
  const shopName = vendor?.vendor_name?.trim();

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">
            {greeting(now)}
            {shopName ? `, ${shopName}` : ''}
          </h1>
          <p className="text-sm text-muted">
            {pending === 0
              ? 'All caught up. New orders will ring and appear here.'
              : `${pending} new order${pending === 1 ? '' : 's'} waiting for you.`}
          </p>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl bg-gradient-to-br from-ink to-brand p-5 text-white shadow-sm">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-white/70">Today so far</p>
        <div className="mt-3 grid grid-cols-3 gap-4">
          <div>
            <p className="text-2xl font-semibold tabular sm:text-3xl">{formatEuro(today.revenue)}</p>
            <p className="text-xs text-white/70 sm:text-sm">earned</p>
          </div>
          <div>
            <p className="text-2xl font-semibold tabular sm:text-3xl">{today.received}</p>
            <p className="text-xs text-white/70 sm:text-sm">orders received</p>
          </div>
          <div>
            <p className="text-2xl font-semibold tabular sm:text-3xl">{today.delivered}</p>
            <p className="text-xs text-white/70 sm:text-sm">completed</p>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="New" value={pending} icon="inbox" tone="bg-pending/10 text-pending" to="/orders?tab=new" hint="Waiting to be accepted" />
        <StatCard label="Preparing" value={buckets.accepted.length} icon="orders" tone="bg-brand/10 text-brand" to="/orders?tab=active" hint="Accepted, being packed" />
        <StatCard label="Ready" value={buckets.readyForPickup.length} icon="check" tone="bg-amber-50 text-amber-600" to="/orders?tab=ready" hint="Waiting for customer or courier" />
        <StatCard label="Out for delivery" value={buckets.outForDelivery.length} icon="truck" tone="bg-indigo-50 text-indigo-600" to="/orders?tab=out" hint="With the courier" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <OrderColumn title="Delivery requests" icon="truck" orders={delivery} now={now} onOpen={(o) => setSelectedId(o.order_id)} empty="No delivery requests" />
        <OrderColumn title="Pickup requests" icon="bag" orders={pickup} now={now} onOpen={(o) => setSelectedId(o.order_id)} empty="No pickup requests" />
      </div>

      {selected && (
        <OrderPanel order={selected} categories={categories} onClose={() => setSelectedId(null)} />
      )}
    </div>
  );
}
