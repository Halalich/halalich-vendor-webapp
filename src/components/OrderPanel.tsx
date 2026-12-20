import { useState } from 'react';
import toast from 'react-hot-toast';
import type { Category, Order } from '../types';
import { formatEuro } from '../domain/price';
import { isPickup } from '../domain/text';
import { orderItemIsPerPiece, vendorLineTotal, vendorOrderTotal } from '../domain/orders';
import { quantityLabel, unitPriceLabel } from '../domain/orderItemDisplay';
import { formatOrderDate } from '../domain/dates';
import { printOrderReceipts } from '../print/receipts';
import { StatusChip } from './StatusChip';
import { useVendorStore } from '../store/VendorStore';
import { Modal } from './ui/Modal';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Icon } from './ui/Icon';
import { OrderAge } from './OrderCard';
import { useNow } from '../hooks/useNow';

function addressLine(order: Order): string {
  const a = order.delivery_address;
  if (!a) return '';
  return [a.street, a.zipcode, a.city, a.country].filter(Boolean).join(', ');
}

/** The steps an order goes through, for the progress bar. */
function steps(pickup: boolean): { status: string; label: string }[] {
  return [
    { status: 'pending', label: 'Placed' },
    { status: 'accepted', label: 'Accepted' },
    { status: 'ready_for_pickup', label: 'Ready' },
    pickup
      ? { status: 'delivered', label: 'Picked up' }
      : { status: 'out_for_delivery', label: 'On the way' },
    ...(pickup ? [] : [{ status: 'delivered', label: 'Delivered' }]),
  ];
}

function Progress({ order, pickup }: { order: Order; pickup: boolean }) {
  if (order.order_status === 'cancelled') {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-danger/5 px-3 py-2 text-sm font-medium text-danger">
        <Icon name="close" className="h-4 w-4" />
        This order was cancelled
      </div>
    );
  }
  const list = steps(pickup);
  const index = list.findIndex((s) => s.status === order.order_status);
  return (
    <ol className="flex items-start" aria-label="Order progress">
      {list.map((step, i) => {
        const done = i <= index;
        return (
          <li key={step.label} className="flex flex-1 flex-col items-center text-center last:flex-none last:w-14">
            <div className="flex w-full items-center">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  done ? 'bg-brand text-white' : 'bg-page text-muted ring-1 ring-slate-200'
                } ${i === index ? 'ring-4 ring-brand/20' : ''}`}
                aria-current={i === index ? 'step' : undefined}
              >
                {done ? <Icon name="check" className="h-3.5 w-3.5" /> : i + 1}
              </span>
              {i < list.length - 1 && <span className={`mx-1 h-0.5 flex-1 rounded ${i < index ? 'bg-brand' : 'bg-slate-200'}`} />}
            </div>
            <span className={`mt-1 self-start text-[11px] ${done ? 'font-medium text-ink' : 'text-muted'}`}>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderPanel({
  order,
  categories,
  onClose,
}: {
  order: Order;
  categories: Category[];
  onClose: () => void;
}) {
  const { setOrderStatus } = useVendorStore();
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmReject, setConfirmReject] = useState(false);
  const pickup = isPickup(order.is_pickup);
  const now = useNow(30_000);
  const address = addressLine(order);

  async function run(status: string, label: string, done: string) {
    setBusy(label);
    try {
      await setOrderStatus(order.order_id, status);
      toast.success(done);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setBusy(null);
    }
  }

  function print() {
    try {
      printOrderReceipts(order);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Print failed');
    }
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.error('Could not copy');
    }
  }

  const primary: { label: string; status: string; done: string } | null =
    order.order_status === 'pending'
      ? { label: 'Accept order', status: 'accepted', done: 'Order accepted' }
      : order.order_status === 'accepted'
        ? { label: 'Mark ready', status: 'ready_for_pickup', done: 'Order marked ready' }
        : order.order_status === 'ready_for_pickup'
          ? pickup
            ? { label: 'Picked up · mark delivered', status: 'delivered', done: 'Order delivered' }
            : { label: 'Hand to courier · out for delivery', status: 'out_for_delivery', done: 'Order out for delivery' }
          : null;

  const itemCount = order.items.length;

  return (
    <>
      <Modal
        variant="drawer"
        onClose={onClose}
        title={
          <span className="flex items-center gap-2">
            Order #{order.order_id.slice(-8)}
            <button
              type="button"
              onClick={() => void copy(order.order_id, 'Order ID')}
              className="rounded-md p-1 text-muted hover:bg-page hover:text-ink"
              aria-label="Copy full order ID"
              title="Copy full order ID"
            >
              <Icon name="copy" className="h-4 w-4" />
            </button>
          </span>
        }
        subtitle={formatOrderDate(order.order_date, now)}
        headerExtra={<StatusChip status={order.order_status} />}
        footer={
          <div className="flex flex-col gap-2">
            {primary && (
              <button
                type="button"
                data-autofocus
                disabled={busy != null}
                onClick={() => void run(primary.status, primary.label, primary.done)}
                className="rounded-xl bg-brand px-4 py-3 font-semibold text-white hover:bg-brand/90 disabled:opacity-60"
              >
                {busy === primary.label ? 'Saving…' : primary.label}
              </button>
            )}
            <div className="flex gap-2">
              {order.order_status === 'pending' && (
                <button
                  type="button"
                  disabled={busy != null}
                  onClick={() => setConfirmReject(true)}
                  className="flex-1 rounded-xl border border-danger/30 px-4 py-2.5 font-semibold text-danger hover:bg-danger/5 disabled:opacity-60"
                >
                  Reject
                </button>
              )}
              <button
                type="button"
                onClick={print}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 font-semibold text-ink hover:bg-page"
              >
                <Icon name="printer" className="h-4 w-4" />
                Print receipts
              </button>
            </div>
          </div>
        }
      >
        <Progress order={order} pickup={pickup} />
        {order.order_status === 'pending' && (
          <div className="mt-4">
            <OrderAge order={order} now={now} />
          </div>
        )}

        <section className="mt-5 rounded-2xl bg-page p-4 text-sm">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand">
              <Icon name={pickup ? 'bag' : 'truck'} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{pickup ? 'Customer pickup' : 'Delivery'}</p>
              {order.scheduled_pickup_time && (
                <p className="mt-0.5 font-medium text-amber-700">Scheduled: {order.scheduled_pickup_time}</p>
              )}
              {!pickup && address && <p className="mt-0.5 text-ink">{address}</p>}
              {order.delivery_address?.bell_name && (
                <p className="text-muted">Bell: {order.delivery_address.bell_name}</p>
              )}
              {!pickup && address && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand/10"
                  >
                    <Icon name="map" className="h-3.5 w-3.5" />
                    Open in Maps
                  </a>
                  <button
                    type="button"
                    onClick={() => void copy(address, 'Address')}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand/10"
                  >
                    <Icon name="copy" className="h-3.5 w-3.5" />
                    Copy address
                  </button>
                </div>
              )}
            </div>
          </div>
          {(order.payment_method || order.coupon_code) && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200 pt-3 text-xs">
              {order.payment_method && (
                <span className="rounded-full bg-white px-2.5 py-1 text-ink">
                  Payment: <strong className="font-semibold">{order.payment_method}</strong>
                  {order.payment_status ? ` · ${order.payment_status}` : ''}
                </span>
              )}
              {order.coupon_code && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-ink">
                  <Icon name="tag" className="h-3.5 w-3.5" />
                  {order.coupon_code}
                </span>
              )}
            </div>
          )}
        </section>

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-muted">
          {itemCount} item{itemCount === 1 ? '' : 's'}
        </h3>
        <ul className="mt-1 divide-y divide-slate-100">
          {order.items.map((item, index) => {
            const perPiece = orderItemIsPerPiece(item, categories);
            return (
              <li key={`${item.product_name}-${index}`} className="flex gap-3 py-3">
                <span className="flex h-8 min-w-12 items-center justify-center rounded-lg bg-brand/10 px-2 text-sm font-bold text-brand tabular">
                  {quantityLabel(item.quantity, perPiece)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-3">
                    <p className="font-medium text-ink">{item.product_name}</p>
                    <p className="font-semibold tabular">{formatEuro(vendorLineTotal(item))}</p>
                  </div>
                  <p className="text-xs text-muted">{unitPriceLabel(item.vendor_price, perPiece)}</p>
                  {item.instructions && (
                    <p className="mt-1.5 rounded-lg bg-amber-50 px-2 py-1 text-sm text-amber-900">
                      <span className="font-semibold">Note:</span> {item.instructions}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex justify-between border-t border-slate-200 pt-4 text-base font-semibold">
          <span>Your total</span>
          <span className="tabular">{formatEuro(vendorOrderTotal(order))}</span>
        </div>
      </Modal>

      {confirmReject && (
        <ConfirmDialog
          title="Reject this order?"
          message={
            <>
              Order <strong>#{order.order_id.slice(-8)}</strong> will be cancelled. This can’t be
              undone.
            </>
          }
          confirmLabel="Reject order"
          cancelLabel="Keep order"
          danger
          busy={busy === 'Reject'}
          onCancel={() => setConfirmReject(false)}
          onConfirm={() => void run('cancelled', 'Reject', 'Order rejected').then(() => setConfirmReject(false))}
        />
      )}
    </>
  );
}
