import { useMemo, useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import { calculateEarnings } from '../domain/earnings';
import { formatEuro } from '../domain/price';
import { useVendorStore } from '../store/VendorStore';
import { computeInsights, percentChange, rangeFor, RANGE_OPTIONS, type Insights, type ProductStat, type RangeId } from '../domain/insights';
import { parseOrderDate, startOfDay } from '../domain/dates';
import { downloadText, ordersToCsv } from '../domain/csv';
import { TrendChart } from '../components/charts/TrendChart';
import { ColumnChart } from '../components/charts/ColumnChart';
import { Icon, type IconName } from '../components/ui/Icon';
import { useNow } from '../hooks/useNow';
import type { Order } from '../types';

const RANGE_KEY = 'halalich-vendor-earnings-range';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function loadRange(): RangeId {
  try {
    const saved = localStorage.getItem(RANGE_KEY);
    if (RANGE_OPTIONS.some((r) => r.id === saved)) return saved as RangeId;
  } catch {
    /* private mode */
  }
  return '30d';
}

function Card({ title, subtitle, action, children, className = '' }: { title: string; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Change vs the previous period. Good/bad colours always come with an arrow and words. */
function Delta({ change, previousLabel, invert = false }: { change: number | null; previousLabel: string; invert?: boolean }) {
  if (change == null) {
    return <p className="mt-1 text-xs text-muted">No sales in the {previousLabel} to compare</p>;
  }
  const flat = Math.abs(change) < 0.5;
  const up = change > 0;
  const good = flat ? null : invert ? !up : up;
  const tone = good == null ? 'text-muted' : good ? 'text-delivered' : 'text-danger';
  return (
    <p className="mt-1 text-xs leading-snug text-muted">
      <span className={`font-medium tabular ${tone}`}>
        {!flat && <Icon name={up ? 'arrowUp' : 'arrowDown'} className="mr-0.5 inline h-3.5 w-3.5 align-[-3px]" />}
        {flat ? 'Same as' : `${Math.abs(change).toFixed(0)}% ${up ? 'up on' : 'down on'}`}
      </span>{' '}
      {previousLabel}
    </p>
  );
}

function Kpi({ label, value, icon, children }: { label: string; value: string; icon: IconName; children?: ReactNode }) {
  return (
    <article className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{label}</p>
        <span className="hidden h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand sm:flex">
          <Icon name={icon} className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-1 text-xl font-semibold text-ink tabular sm:mt-2 sm:text-2xl lg:text-3xl">{value}</p>
      {children}
    </article>
  );
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="inline-flex flex-wrap rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${value === o.id ? 'bg-brand text-white shadow-sm' : 'text-muted hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function BestSellers({ products }: { products: ProductStat[] }) {
  const [by, setBy] = useState<'revenue' | 'quantity'>('revenue');
  const sorted = useMemo(
    () => [...products].sort((a, b) => (by === 'revenue' ? b.revenue - a.revenue : b.quantity - a.quantity)).slice(0, 8),
    [products, by],
  );
  const total = products.reduce((sum, p) => sum + p.revenue, 0);
  const max = Math.max(0, ...sorted.map((p) => (by === 'revenue' ? p.revenue : p.quantity)));

  return (
    <Card
      title="Best sellers"
      subtitle={`${products.length} product${products.length === 1 ? '' : 's'} sold`}
      action={
        <Segmented
          label="Rank best sellers by"
          value={by}
          onChange={setBy}
          options={[
            { id: 'revenue', label: 'Revenue' },
            { id: 'quantity', label: 'Quantity' },
          ]}
        />
      }
    >
      {sorted.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">No products sold in this period.</p>
      ) : (
        <ol className="space-y-3">
          {sorted.map((p, i) => {
            const value = by === 'revenue' ? p.revenue : p.quantity;
            const unit = p.perPiece ? 'stk' : 'kg';
            const share = total > 0 ? (p.revenue / total) * 100 : 0;
            return (
              <li key={p.name} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-x-3 gap-y-1">
                <span className={`text-sm font-semibold tabular ${i < 3 ? 'text-brand' : 'text-muted'}`}>{i + 1}</span>
                <span className="truncate text-sm font-medium text-ink" title={p.name}>
                  {p.name}
                </span>
                <span className="text-right text-sm font-semibold text-ink tabular">
                  {by === 'revenue' ? formatEuro(p.revenue) : `${Number(p.quantity.toFixed(2))} ${unit}`}
                </span>
                <span />
                <span className="h-2 overflow-hidden rounded-full bg-page">
                  <span className="block h-full rounded-full bg-brand" style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }} />
                </span>
                <span className="text-right text-xs text-muted tabular">
                  {by === 'revenue'
                    ? `${share.toFixed(0)}% · ${p.orders} order${p.orders === 1 ? '' : 's'}`
                    : `${formatEuro(p.revenue)}`}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

function SplitCard({ split }: { split: Insights['split'] }) {
  const total = split.pickup.revenue + split.delivery.revenue;
  const rows = [
    { key: 'delivery', label: 'Delivery', icon: 'truck' as IconName, color: 'bg-series-1', ...split.delivery },
    { key: 'pickup', label: 'Pickup', icon: 'bag' as IconName, color: 'bg-series-2', ...split.pickup },
  ];
  return (
    <Card title="Pickup vs delivery" subtitle="Share of revenue from completed orders">
      {total === 0 ? (
        <p className="py-8 text-center text-sm text-muted">No completed orders in this period.</p>
      ) : (
        <>
          <div className="flex h-7 gap-0.5 overflow-hidden" role="img" aria-label={rows.map((r) => `${r.label} ${((r.revenue / total) * 100).toFixed(0)}%`).join(', ')}>
            {rows.map((r) =>
              r.revenue > 0 ? (
                <div
                  key={r.key}
                  className={`${r.color} flex items-center rounded px-2 text-xs font-semibold text-white`}
                  style={{ width: `${(r.revenue / total) * 100}%` }}
                >
                  {r.revenue / total >= 0.12 ? `${((r.revenue / total) * 100).toFixed(0)}%` : ''}
                </div>
              ) : null,
            )}
          </div>
          <ul className="mt-5 space-y-3">
            {rows.map((r) => (
              <li key={r.key} className="flex items-center gap-3 text-sm">
                <span className={`h-3 w-3 shrink-0 rounded-sm ${r.color}`} aria-hidden />
                <Icon name={r.icon} className="hidden h-4 w-4 text-muted sm:block" />
                <span className="flex-1 font-medium text-ink">{r.label}</span>
                <span className="whitespace-nowrap text-muted tabular">
                  {r.orders} order{r.orders === 1 ? '' : 's'}
                </span>
                <span className="whitespace-nowrap text-right font-semibold text-ink tabular sm:w-24">{formatEuro(r.revenue)}</span>
                <span className="w-10 text-right text-muted tabular">{((r.revenue / total) * 100).toFixed(0)}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function ordersInRange(orders: Order[], rangeId: RangeId, now: Date): Order[] {
  const { current } = rangeFor(rangeId, now);
  return orders.filter((o) => {
    const d = parseOrderDate(o.order_date);
    if (!d) return rangeId === 'all';
    return (current.start == null || d >= current.start) && d < current.end;
  });
}

export function EarningsPage() {
  const { buckets, categories } = useVendorStore();
  const [rangeId, setRangeId] = useState<RangeId>(loadRange);
  const [showTable, setShowTable] = useState(false);
  const now = useNow(60_000);
  // Ranges only depend on the calendar day, so recompute at midnight rather than every minute.
  const dayStamp = startOfDay(now).getTime();

  const insights = useMemo(
    () => computeInsights(buckets.all, categories, rangeId, new Date(dayStamp)),
    [buckets.all, categories, rangeId, dayStamp],
  );
  const allTime = useMemo(() => calculateEarnings(buckets.delivered), [buckets.delivered]);
  const option = RANGE_OPTIONS.find((r) => r.id === rangeId) ?? RANGE_OPTIONS[1];
  const { totals, previous } = insights;
  const hasSales = totals.orders > 0;

  function chooseRange(id: RangeId) {
    setRangeId(id);
    try {
      localStorage.setItem(RANGE_KEY, id);
    } catch {
      /* ignore */
    }
  }

  function exportCsv() {
    const list = ordersInRange(buckets.all, rangeId, new Date());
    if (list.length === 0) {
      toast.error('No orders in this period to export');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadText(`halalich-orders-${rangeId}-${stamp}.csv`, ordersToCsv(list));
    toast.success(`Exported ${list.length} order${list.length === 1 ? '' : 's'}`);
  }

  const trend = insights.series.map((p) => ({
    key: p.key,
    label: p.label,
    fullLabel: p.fullLabel,
    value: p.revenue,
    secondary: `${p.orders} order${p.orders === 1 ? '' : 's'}`,
  }));

  const busiestHour = insights.byHour.indexOf(Math.max(...insights.byHour));
  const busiestDay = insights.byWeekday.indexOf(Math.max(...insights.byWeekday));
  const anyTraffic = insights.byHour.some((n) => n > 0);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Earnings &amp; insights</h1>
          <p className="text-sm text-muted">Your share of completed orders · calculated from your order history</p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium hover:border-brand/40"
        >
          <Icon name="download" className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      <div className="no-print sticky top-[57px] z-10 -mx-4 mt-5 bg-page/90 px-4 py-2 backdrop-blur md:-mx-8 md:px-8">
        <Segmented label="Period" value={rangeId} onChange={chooseRange} options={RANGE_OPTIONS.map((r) => ({ id: r.id, label: r.label }))} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi label="Revenue" value={formatEuro(totals.revenue)} icon="earnings">
          {previous && <Delta change={percentChange(totals.revenue, previous.revenue)} previousLabel={option.previousLabel} />}
        </Kpi>
        <Kpi label="Completed orders" value={String(totals.orders)} icon="check">
          {previous && <Delta change={percentChange(totals.orders, previous.orders)} previousLabel={option.previousLabel} />}
        </Kpi>
        <Kpi label="Average order" value={formatEuro(totals.averageOrder)} icon="orders">
          {previous && hasSales && previous.orders > 0 && (
            <Delta change={percentChange(totals.averageOrder, previous.averageOrder)} previousLabel={option.previousLabel} />
          )}
        </Kpi>
        <Kpi label="Cancelled" value={`${insights.cancelRate.toFixed(0)}%`} icon="close">
          <p className="mt-1 text-xs text-muted tabular">
            {insights.cancelled} of {insights.cancelled + totals.orders} finished orders
            {insights.open > 0 ? ` · ${insights.open} still open` : ''}
          </p>
        </Kpi>
      </div>

      <Card
        className="mt-4"
        title="Revenue over time"
        subtitle={
          insights.bestBucket
            ? `Best ${insights.granularity === 'day' ? 'day' : 'month'}: ${insights.bestBucket.fullLabel} · ${formatEuro(insights.bestBucket.revenue)}`
            : `By ${insights.granularity}`
        }
        action={
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-ink hover:bg-page"
          >
            {showTable ? 'Show chart' : 'Show table'}
          </button>
        }
      >
        {showTable ? (
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white text-left text-muted">
                <tr>
                  <th className="py-2 font-medium">{insights.granularity === 'day' ? 'Day' : 'Month'}</th>
                  <th className="py-2 text-right font-medium">Orders</th>
                  <th className="py-2 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...insights.series].reverse().map((p) => (
                  <tr key={p.key}>
                    <td className="py-2 text-ink">{p.fullLabel}</td>
                    <td className="py-2 text-right tabular">{p.orders}</td>
                    <td className="py-2 text-right font-medium tabular">{formatEuro(p.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : hasSales ? (
          <TrendChart points={trend} formatValue={formatEuro} ariaLabel={`Revenue by ${insights.granularity}, ${option.label}`} />
        ) : (
          <div className="flex h-60 flex-col items-center justify-center text-center text-sm text-muted">
            <Icon name="earnings" className="h-8 w-8" />
            <p className="mt-2">No completed orders in this period yet.</p>
          </div>
        )}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <BestSellers products={insights.products} />
        <SplitCard split={insights.split} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card
          title="When orders come in"
          subtitle={anyTraffic ? `Busiest around ${String(busiestHour).padStart(2, '0')}:00` : 'By hour of day'}
        >
          {anyTraffic ? (
            <ColumnChart
              ariaLabel="Orders by hour of day"
              labelEvery={3}
              unit={(n) => `${n} order${n === 1 ? '' : 's'}`}
              columns={insights.byHour.map((value, h) => ({
                label: String(h).padStart(2, '0'),
                fullLabel: `${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59`,
                value,
              }))}
            />
          ) : (
            <p className="py-8 text-center text-sm text-muted">No orders in this period.</p>
          )}
        </Card>
        <Card title="Busiest days" subtitle={anyTraffic ? `${WEEKDAYS_FULL[busiestDay]} is your busiest day` : 'By day of week'}>
          {anyTraffic ? (
            <ColumnChart
              ariaLabel="Orders by day of week"
              unit={(n) => `${n} order${n === 1 ? '' : 's'}`}
              columns={insights.byWeekday.map((value, i) => ({ label: WEEKDAYS[i], fullLabel: WEEKDAYS_FULL[i], value }))}
            />
          ) : (
            <p className="py-8 text-center text-sm text-muted">No orders in this period.</p>
          )}
        </Card>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl bg-white/60 px-5 py-3 text-sm text-muted">
        <span>
          All time: <strong className="text-ink tabular">{formatEuro(allTime.totalEarnings)}</strong> from{' '}
          <span className="tabular">{allTime.totalOrders}</span> completed orders
        </span>
        {insights.undated > 0 && (
          <span>
            {insights.undated} completed order{insights.undated === 1 ? ' has' : 's have'} no date, so {insights.undated === 1 ? 'it’s' : 'they’re'} left out of the charts and only counted in the all-time total.
          </span>
        )}
      </div>
    </div>
  );
}
