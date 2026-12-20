import { useState } from 'react';
import toast from 'react-hot-toast';
import type { Product } from '../types';
import { decrement, hasChanged, increment, parseQty } from '../domain/stock';
import { useVendorStore } from '../store/VendorStore';
import { Modal } from './ui/Modal';

export function StockModal({
  product,
  onClose,
}: {
  product: Product;
  onClose: () => void;
}) {
  const { saveProduct } = useVendorStore();
  const [qty, setQty] = useState(String(product.product_qty));
  const [busy, setBusy] = useState(false);
  const parsed = parseQty(qty, product.product_qty);
  const changed = hasChanged(qty, product.product_qty);
  const belowZero = parsed < 0;

  async function save() {
    if (belowZero) {
      toast.error('Stock cannot go below 0');
      return;
    }
    if (!changed) {
      toast.error('Stock is unchanged');
      return;
    }
    setBusy(true);
    try {
      await saveProduct({ ...product, product_qty: Math.max(0, parsed) }, { sendQty: true });
      toast.success('Stock updated');
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Stock update failed');
    } finally {
      setBusy(false);
    }
  }

  const unit = product.product_is_per_kg ? 'kg' : 'stk';

  return (
    <Modal
      title="Update stock"
      subtitle={product.product_name}
      onClose={onClose}
      size="sm"
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-slate-200 py-2.5 hover:bg-page">
            Cancel
          </button>
          <button
            type="submit"
            form="stock-form"
            disabled={busy || !changed || belowZero}
            className="flex-1 rounded-xl bg-brand py-2.5 font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      }
    >
      <form
        id="stock-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Decrease by 1"
            className="h-12 w-12 rounded-xl border border-slate-200 text-xl hover:bg-page"
            onClick={() => setQty(String(decrement(parsed)))}
          >
            −
          </button>
          <label className="flex-1">
            <span className="sr-only">Stock in {unit}</span>
            <input
              data-autofocus
              inputMode="decimal"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              onFocus={(e) => e.target.select()}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-center text-2xl font-semibold tabular"
            />
          </label>
          <button
            type="button"
            aria-label="Increase by 1"
            className="h-12 w-12 rounded-xl border border-slate-200 text-xl hover:bg-page"
            onClick={() => setQty(String(increment(parsed)))}
          >
            +
          </button>
        </div>
        <div className="mt-3 flex justify-center gap-2">
          {[5, 10, 25].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setQty(String(Math.round((parsed + n) * 1000) / 1000))}
              className="rounded-full bg-page px-3 py-1 text-sm font-medium text-ink hover:bg-brand/10"
            >
              +{n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setQty('0')}
            className="rounded-full bg-page px-3 py-1 text-sm font-medium text-danger hover:bg-danger/10"
          >
            Sold out
          </button>
        </div>
        <p className="mt-4 text-center text-sm text-muted tabular" aria-live="polite">
          {belowZero ? (
            <span className="text-danger">Cannot go below 0</span>
          ) : changed ? (
            <>
              {product.product_qty} {unit} → <strong className="text-ink">{Math.max(0, parsed)} {unit}</strong>
            </>
          ) : (
            <>Currently {product.product_qty} {unit}</>
          )}
        </p>
      </form>
    </Modal>
  );
}
