import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useVendorStore } from '../store/VendorStore';
import { OrderCard } from '../components/OrderCard';
import { OrderPanel } from '../components/OrderPanel';
import { Icon, type IconName } from '../components/ui/Icon';
import { matchesOrderSearch, sortOrders, type SortDir } from '../domain/orderList';
import { useNow } from '../hooks/useNow';
import type { Order, OrderBuckets } from '../types';

type TabId = 'new' | 'active' | 'ready' | 'out' | 'completed' | 'cancelled';

const tabs: {
  id: TabId;
  label: string;
  pick: (b: OrderBuckets, pending: Order[]) => Order[];
  sort: SortDir;
  empty: { icon: IconName; text: string };
}[] = [
  { id: 'new', label: 'New', pick: (_b, p) => p, sort: 'oldest', empty: { icon: 'inbox', text: 'No new orders right now.' } },
  { id: 'active', label: 'Preparing', pick: (b) => b.accepted, sort: 'oldest', empty: { icon: 'orders', text: 'Nothing being prepared. Accepted orders show up here.' } },
  { id: 'ready', label: 'Ready', pick: (b) => b.readyForPickup, sort: 'oldest', empty: { icon: 'check', text: 'No orders waiting for pickup or a courier.' } },
  { id: 'out', label: 'Out for delivery', pick: (b) => b.outForDelivery, sort: 'oldest', empty: { icon: 'truck', text: 'No orders on the road.' } },
  { id: 'completed', label: 'Completed', pick: (b) => b.delivered, sort: 'newest', empty: { icon: 'check', text: 'No delivered orders yet.' } },
  { id: 'cancelled', label: 'Cancelled', pick: (b) => b.cancelled, sort: 'newest', empty: { icon: 'close', text: 'No cancelled orders.' } },
];

const PAGE = 30;

export function OrdersPage() {
  const { buckets, pendingOrders, categories } = useVendorStore();
  const [params, setParams] = useSearchParams();
  const tab = tabs.find((t) => t.id === params.get('tab')) ?? tabs[1];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortOverride, setSortOverride] = useState<SortDir | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const now = useNow(30_000);
  const sort = sortOverride ?? tab.sort;

  const source = tab.pick(buckets, pendingOrders);
  const list = useMemo(
    () => sortOrders(source.filter((o) => matchesOrderSearch(o, query)), sort),
    [source, query, sort],
  );
  // Look the order up in fresh data so the panel follows polling updates.
  const selected = selectedId ? buckets.all.find((o) => o.order_id === selectedId) ?? null : null;

  function chooseTab(id: TabId) {
    setParams({ tab: id });
    setSortOverride(null);
    setLimit(PAGE);
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Orders</h1>
          <p className="text-sm text-muted">Every order, from new to delivered</p>
        </div>
      </div>

      <div className="-mx-4 mt-6 overflow-x-auto px-4 md:mx-0 md:px-0" role="tablist" aria-label="Order status">
        <div className="flex w-max gap-2">
          {tabs.map((item) => {
            const count = item.pick(buckets, pendingOrders).length;
            const active = tab.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => chooseTab(item.id)}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
                  active ? 'bg-brand text-white shadow-sm' : 'bg-white text-ink border border-slate-200 hover:border-brand/40'
                }`}
              >
                {item.label}
                <span
                  className={`rounded-full px-1.5 text-xs tabular ${
                    active ? 'bg-white/20' : item.id === 'new' && count > 0 ? 'bg-pending text-white' : 'bg-page text-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">Search orders</span>
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Search by order #, product, note, bell name or street"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm"
          />
        </label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm text-muted">
          Sort
          <select
            value={sort}
            onChange={(e) => setSortOverride(e.target.value as SortDir)}
            className="bg-transparent py-2.5 font-medium text-ink outline-none"
          >
            <option value="oldest">Oldest first</option>
            <option value="newest">Newest first</option>
          </select>
        </label>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3" role="tabpanel">
        {list.length === 0 && (
          <div className="col-span-full flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-page text-muted">
              <Icon name={query ? 'search' : tab.empty.icon} className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm text-muted">
              {query ? `No orders in “${tab.label}” match “${query}”.` : tab.empty.text}
            </p>
          </div>
        )}
        {list.slice(0, limit).map((order) => (
          <OrderCard
            key={order.order_id}
            order={order}
            now={now}
            showAge={order.order_status === 'pending'}
            onClick={() => setSelectedId(order.order_id)}
          />
        ))}
      </div>
      {list.length > limit && (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => setLimit((n) => n + PAGE)}
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium hover:border-brand/40"
          >
            Show more ({list.length - limit} left)
          </button>
        </div>
      )}
      {selected && (
        <OrderPanel order={selected} categories={categories} onClose={() => setSelectedId(null)} />
      )}
    </div>
  );
}
