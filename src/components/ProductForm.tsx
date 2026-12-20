import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import type { Category, Product } from '../types';
import { capitalizeFirstLetter } from '../domain/text';
import { hasChanged, parseQty } from '../domain/stock';
import { hasDuplicateCategoryName, MAX_CATEGORIES } from '../domain/orders';
import { uploadVendorImage } from '../api/vendorApi';
import { useAuth } from '../auth/AuthContext';
import { useVendorStore } from '../store/VendorStore';
import { Modal } from './ui/Modal';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Icon } from './ui/Icon';

interface Props {
  categories: Category[];
  product?: Product;
  /** Category picked for a new product, e.g. the one being viewed. */
  defaultCategoryId?: string;
  onClose: () => void;
}

export function ProductForm({ categories, product, defaultCategoryId, onClose }: Props) {
  const { vendorId } = useAuth();
  const { addProduct, saveProduct, addCategory } = useVendorStore();
  const isEdit = Boolean(product);
  const [name, setName] = useState(product?.product_name ?? '');
  const [description, setDescription] = useState(product?.product_description ?? '');
  const [price, setPrice] = useState(product ? String(product.product_price) : '');
  const [qty, setQty] = useState(product ? String(product.product_qty) : '0');
  const [perKg, setPerKg] = useState(product?.product_is_per_kg ?? true);
  const [active, setActive] = useState((product?.product_status ?? 'active') === 'active');
  const [categoryId, setCategoryId] = useState(product?.category_id ?? defaultCategoryId ?? categories[0]?.cat_id ?? '');
  const [imageUrl, setImageUrl] = useState(product?.product_image ?? '');
  const [newCategory, setNewCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const dirty =
    name !== (product?.product_name ?? '') ||
    description !== (product?.product_description ?? '') ||
    price !== (product ? String(product.product_price) : '') ||
    qty !== (product ? String(product.product_qty) : '0') ||
    perKg !== (product?.product_is_per_kg ?? true) ||
    active !== ((product?.product_status ?? 'active') === 'active') ||
    imageUrl !== (product?.product_image ?? '');

  function requestClose() {
    if (dirty && !busy) setConfirmDiscard(true);
    else onClose();
  }

  async function onFile(file: File | undefined) {
    if (!file || !vendorId) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose an image file');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadVendorImage(vendorId, file, 'products');
      setImageUrl(url);
      toast.success('Image uploaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Image upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function createCat() {
    const trimmed = capitalizeFirstLetter(newCategory.trim());
    if (!trimmed) return;
    if (categories.length >= MAX_CATEGORIES) {
      toast.error('Maximum 5 categories');
      return;
    }
    if (hasDuplicateCategoryName(trimmed, categories)) {
      toast.error('Category name already exists');
      return;
    }
    try {
      await addCategory(trimmed);
      setNewCategory('');
      toast.success('Category created');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create category');
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const parsedPrice = parseQty(price, 0);
    if (!name.trim() || !description.trim()) {
      toast.error('Name and description are required');
      return;
    }
    if (!(parsedPrice > 0)) {
      toast.error('Price must be greater than 0');
      return;
    }
    if (!categoryId) {
      toast.error('Select a category');
      return;
    }
    const stock = Math.max(0, parseQty(qty, 0));
    setBusy(true);
    try {
      if (isEdit && product) {
        // The quantity replaces the live stock, so it is only sent when the vendor changed it. The
        // number loaded into this form may be stale by now (sales, orders).
        await saveProduct(
          {
            ...product,
            product_name: capitalizeFirstLetter(name.trim()),
            product_description: capitalizeFirstLetter(description.trim()),
            product_price: parsedPrice,
            product_qty: stock,
            product_image: imageUrl || product.product_image,
            product_status: active ? 'active' : 'inactive',
            product_is_per_kg: perKg,
          },
          { sendQty: hasChanged(qty, product.product_qty) },
        );
        toast.success('Product updated');
      } else {
        await addProduct(categoryId, {
          product_name: capitalizeFirstLetter(name.trim()),
          product_description: capitalizeFirstLetter(description.trim()),
          product_price: parsedPrice,
          product_qty: stock,
          product_image: imageUrl || undefined,
          product_status: active ? 'active' : 'inactive',
          product_is_per_kg: perKg,
        });
        toast.success('Product added');
      }
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  const input = 'w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm';
  const unitLabel = perKg ? 'kg' : 'stk';

  return (
    <>
      <Modal
        title={isEdit ? 'Edit product' : 'Add product'}
        subtitle={isEdit ? product?.product_name : 'Customers see this in the Halalich app'}
        onClose={requestClose}
        size="lg"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={requestClose} className="flex-1 rounded-xl border border-slate-200 py-2.5 hover:bg-page">
              Cancel
            </button>
            <button
              type="submit"
              form="product-form"
              disabled={busy || uploading}
              className="flex-1 rounded-xl bg-brand py-2.5 font-semibold text-white hover:bg-brand/90 disabled:opacity-60"
            >
              {busy ? 'Saving…' : uploading ? 'Uploading image…' : isEdit ? 'Save changes' : 'Add product'}
            </button>
          </div>
        }
      >
        <form id="product-form" onSubmit={(e) => void onSubmit(e)} className="grid gap-5 sm:grid-cols-[160px_1fr]">
          <div>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void onFile(e.dataTransfer.files?.[0]);
              }}
              className={`relative flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed text-center text-xs text-muted transition ${
                dragOver ? 'border-brand bg-brand/5' : 'border-slate-200 hover:border-brand/50'
              }`}
            >
              {imageUrl ? (
                <img src={imageUrl} alt="Product" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <>
                  <Icon name="plus" className="h-6 w-6" />
                  <span className="mt-1 px-2">Drop a photo or click to choose</span>
                </>
              )}
              {imageUrl && !uploading && (
                <span className="absolute inset-x-0 bottom-0 bg-ink/60 py-1 text-white">Change photo</span>
              )}
              {uploading && (
                <span className="absolute inset-0 flex items-center justify-center bg-white/80">
                  <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand/20 border-t-brand" />
                </span>
              )}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="grid gap-4">
            <label className="grid gap-1 text-sm font-medium text-ink">
              Name
              <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} className={input} required />
            </label>
            <label className="grid gap-1 text-sm font-medium text-ink">
              Description
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={`${input} min-h-20`}
                required
              />
            </label>
            <fieldset>
              <legend className="mb-1 text-sm font-medium text-ink">Sold by</legend>
              <div className="inline-flex rounded-xl bg-page p-1" role="radiogroup">
                {[
                  { v: true, label: 'Weight (kg)' },
                  { v: false, label: 'Piece (stk)' },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    role="radio"
                    aria-checked={perKg === opt.v}
                    onClick={() => setPerKg(opt.v)}
                    className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                      perKg === opt.v ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm font-medium text-ink">
                Price per {unitLabel}
                <span className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">€</span>
                  <input
                    inputMode="decimal"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="0,00"
                    className={`${input} pl-7`}
                  />
                </span>
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                Stock ({unitLabel})
                <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} className={input} />
              </label>
            </div>
            {!isEdit && (
              <div className="grid gap-1 text-sm font-medium text-ink">
                <label htmlFor="product-category">Category</label>
                <div className="flex gap-2">
                  <select
                    id="product-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className={`${input} flex-1`}
                  >
                    {categories.length === 0 && <option value="">No categories yet</option>}
                    {categories.map((c) => (
                      <option key={c.cat_id} value={c.cat_id}>
                        {c.cat_name}
                      </option>
                    ))}
                  </select>
                </div>
                {categories.length < MAX_CATEGORIES && (
                  <div className="mt-1 flex gap-2">
                    <input
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void createCat();
                        }
                      }}
                      placeholder="Or create a new category"
                      className={`${input} flex-1 font-normal`}
                    />
                    <button
                      type="button"
                      onClick={() => void createCat()}
                      disabled={!newCategory.trim()}
                      className="rounded-xl border border-slate-200 px-3 text-sm font-medium hover:bg-page disabled:opacity-50"
                    >
                      Create
                    </button>
                  </div>
                )}
              </div>
            )}
            <label className="flex items-center justify-between gap-3 rounded-xl bg-page px-3 py-2.5 text-sm">
              <span>
                <span className="font-medium text-ink">Visible to customers</span>
                <span className="block text-xs text-muted">Turn off to hide it without deleting.</span>
              </span>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-5 w-5 accent-brand"
              />
            </label>
          </div>
        </form>
      </Modal>
      {confirmDiscard && (
        <ConfirmDialog
          title="Discard changes?"
          message="Your changes to this product haven’t been saved."
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          danger
          onCancel={() => setConfirmDiscard(false)}
          onConfirm={onClose}
        />
      )}
    </>
  );
}
