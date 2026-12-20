import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { formatEuro } from '../domain/price';
import { useVendorStore } from '../store/VendorStore';
import { ProductForm } from '../components/ProductForm';
import { StockModal } from '../components/StockModal';
import { CategoryManager } from '../components/CategoryManager';
import { Icon } from '../components/ui/Icon';
import type { Product } from '../types';

const LOW_STOCK = 5;

const ALL = '__all';
const LOW = '__low';

function isActive(product: Product): boolean {
  return (product.product_status ?? 'active') === 'active';
}

function ActiveSwitch({ product }: { product: Product }) {
  const { saveProduct } = useVendorStore();
  const [busy, setBusy] = useState(false);
  const on = isActive(product);

  async function toggle() {
    setBusy(true);
    try {
      await saveProduct({ ...product, product_status: on ? 'inactive' : 'active' });
      toast.success(on ? `${product.product_name} hidden from customers` : `${product.product_name} is live`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not change status');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={() => void toggle()}
      className="flex items-center gap-2 text-sm text-muted disabled:opacity-60"
    >
      <span className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition ${on ? 'bg-brand' : 'bg-slate-300'}`}>
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-4.5' : 'left-0.5'}`}
        />
      </span>
      {busy ? 'Saving…' : on ? 'Visible' : 'Hidden'}
    </button>
  );
}

function ProductCard({
  product,
  categoryName,
  onStock,
  onEdit,
}: {
  product: Product;
  categoryName?: string;
  onStock: () => void;
  onEdit: () => void;
}) {
  const low = product.product_qty < LOW_STOCK;
  const out = product.product_qty <= 0;
  const active = isActive(product);
  const unit = product.product_is_per_kg ? 'kg' : 'stk';
  return (
    <article
      className={`flex flex-col rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md ${
        active ? 'border-slate-100' : 'border-dashed border-slate-200 bg-white/70'
      }`}
    >
      <div className="flex gap-3">
        {product.product_image ? (
          <img
            src={product.product_image}
            alt=""
            loading="lazy"
            className={`h-20 w-20 shrink-0 rounded-xl object-cover ${active ? '' : 'grayscale opacity-70'}`}
          />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-page text-2xl font-semibold text-muted">
            {product.product_name.charAt(0).toUpperCase() || '?'}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-ink">{product.product_name}</h3>
          {categoryName && <p className="text-xs text-muted">{categoryName}</p>}
          <p className="text-sm text-muted line-clamp-2">{product.product_description}</p>
          <p className="mt-1 text-sm font-semibold text-brand tabular">
            {formatEuro(product.product_price)} <span className="font-normal text-muted">/ {unit}</span>
          </p>
        </div>
      </div>
      <div className="mb-4 mt-3 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular ${
            out ? 'bg-danger/10 text-danger' : low ? 'bg-amber-50 text-amber-700' : 'bg-delivered/10 text-delivered'
          }`}
        >
          {(out || low) && <Icon name="alert" className="h-3.5 w-3.5" />}
          {out ? 'Out of stock' : `${product.product_qty} ${unit} in stock${low ? ' · low' : ''}`}
        </span>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <ActiveSwitch product={product} />
        <div className="flex gap-2">
          <button type="button" onClick={onStock} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm hover:bg-page">
            Stock
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm hover:bg-page"
          >
            <Icon name="edit" className="h-4 w-4" />
            Edit
          </button>
        </div>
      </div>
    </article>
  );
}

export function ProductsPage() {
  const { categories } = useVendorStore();
  const [filter, setFilter] = useState<string>(ALL);
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | undefined>(undefined);
  const [stockId, setStockId] = useState<string | null>(null);
  const [manageCats, setManageCats] = useState(false);

  const allProducts = useMemo(() => categories.flatMap((c) => c.products), [categories]);
  const lowCount = allProducts.filter((p) => p.product_qty < LOW_STOCK).length;
  const hiddenCount = allProducts.filter((p) => !isActive(p)).length;
  const catName = useMemo(() => new Map(categories.map((c) => [c.cat_id, c.cat_name])), [categories]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list =
      filter === ALL
        ? allProducts
        : filter === LOW
          ? allProducts.filter((p) => p.product_qty < LOW_STOCK)
          : categories.find((c) => c.cat_id === filter)?.products ?? [];
    if (q) {
      list = list.filter((p) => `${p.product_name} ${p.product_description}`.toLowerCase().includes(q));
    }
    return filter === LOW ? [...list].sort((a, b) => a.product_qty - b.product_qty) : list;
  }, [allProducts, categories, filter, query]);

  // Re-read from the catalog so the stock dialog never shows a stale number.
  const stock = stockId ? allProducts.find((p) => p.product_id === stockId) ?? null : null;
  const empty = categories.length === 0;
  const showCategoryName = filter === ALL || filter === LOW;

  const pill = (id: string, label: string, count?: number, tone?: string) => (
    <button
      key={id}
      type="button"
      onClick={() => setFilter(id)}
      aria-pressed={filter === id}
      className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
        filter === id ? 'bg-brand text-white shadow-sm' : 'border border-slate-200 bg-white hover:border-brand/40'
      }`}
    >
      {label}
      {count != null && (
        <span className={`rounded-full px-1.5 text-xs tabular ${filter === id ? 'bg-white/20' : tone ?? 'bg-page text-muted'}`}>
          {count}
        </span>
      )}
    </button>
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Products</h1>
          <p className="text-sm text-muted">
            {allProducts.length} product{allProducts.length === 1 ? '' : 's'}
            {hiddenCount > 0 ? ` · ${hiddenCount} hidden` : ''}
            {lowCount > 0 ? ` · ${lowCount} low on stock` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setManageCats(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium hover:border-brand/40"
          >
            <Icon name="tag" className="h-4 w-4" />
            Categories
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(undefined);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90"
          >
            <Icon name="plus" className="h-4 w-4" />
            Add product
          </button>
        </div>
      </div>
      {empty ? (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/10 text-brand">
            <Icon name="box" className="h-7 w-7" />
          </span>
          <p className="mt-4 font-semibold text-ink">Set up your shop’s catalog</p>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Create a category (for example “Lamb” or “Poultry”), then add the products you sell.
          </p>
          <button
            type="button"
            onClick={() => setManageCats(true)}
            className="mt-5 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white"
          >
            Create a category
          </button>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap gap-2">
            {pill(ALL, 'All', allProducts.length)}
            {categories.map((c) => pill(c.cat_id, c.cat_name, c.products.length))}
            {lowCount > 0 && pill(LOW, 'Low stock', lowCount, 'bg-amber-100 text-amber-800')}
          </div>
          <label className="relative mt-4 block max-w-md">
            <span className="sr-only">Search products</span>
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm"
            />
          </label>
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.length === 0 && (
              <p className="col-span-full rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-muted">
                {query ? `No products match “${query}”.` : 'No products in this category yet.'}
              </p>
            )}
            {shown.map((product) => (
              <ProductCard
                key={product.product_id}
                product={product}
                categoryName={showCategoryName ? catName.get(product.category_id) : undefined}
                onStock={() => setStockId(product.product_id)}
                onEdit={() => {
                  setEditing(product);
                  setFormOpen(true);
                }}
              />
            ))}
          </div>
        </>
      )}
      {formOpen && (
        <ProductForm
          categories={categories}
          product={editing}
          defaultCategoryId={filter !== ALL && filter !== LOW ? filter : undefined}
          onClose={() => setFormOpen(false)}
        />
      )}
      {stock && <StockModal product={stock} onClose={() => setStockId(null)} />}
      {manageCats && <CategoryManager categories={categories} onClose={() => setManageCats(false)} />}
    </div>
  );
}
