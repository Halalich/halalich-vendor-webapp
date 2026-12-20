import { useState } from 'react';
import toast from 'react-hot-toast';
import type { Category } from '../types';
import { hasDuplicateCategoryName, MAX_CATEGORIES } from '../domain/orders';
import { capitalizeFirstLetter } from '../domain/text';
import { useVendorStore } from '../store/VendorStore';
import { Modal } from './ui/Modal';
import { Icon } from './ui/Icon';

function validate(name: string, categories: Category[], exceptId?: string): string | null {
  if (!name) return 'Enter a name';
  if (hasDuplicateCategoryName(name, categories, exceptId)) return 'A category with this name already exists';
  return null;
}

function CategoryRow({ category, categories }: { category: Category; categories: Category[] }) {
  const { renameCategory } = useVendorStore();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.cat_name);
  const [busy, setBusy] = useState(false);

  async function save() {
    const next = capitalizeFirstLetter(name.trim());
    if (next === category.cat_name) {
      setEditing(false);
      return;
    }
    const error = validate(next, categories, category.cat_id);
    if (error) {
      toast.error(error);
      return;
    }
    setBusy(true);
    try {
      await renameCategory(category.cat_id, next);
      toast.success('Category renamed');
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Rename failed');
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <li className="flex items-center gap-3 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <Icon name="tag" className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-ink">{category.cat_name}</p>
          <p className="text-xs text-muted">
            {category.products.length} product{category.products.length === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setName(category.cat_name);
            setEditing(true);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm hover:bg-page"
        >
          <Icon name="edit" className="h-4 w-4" />
          Rename
        </button>
      </li>
    );
  }

  return (
    <li className="py-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="sr-only" htmlFor={`cat-${category.cat_id}`}>
          New name for {category.cat_name}
        </label>
        <input
          id={`cat-${category.cat_id}`}
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              e.nativeEvent.stopImmediatePropagation();
              setEditing(false);
            }
          }}
          className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <button type="button" onClick={() => setEditing(false)} className="rounded-xl border border-slate-200 px-3 text-sm">
          Cancel
        </button>
        <button type="submit" disabled={busy} className="rounded-xl bg-brand px-3 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? 'Saving…' : 'Save'}
        </button>
      </form>
    </li>
  );
}

export function CategoryManager({ categories, onClose }: { categories: Category[]; onClose: () => void }) {
  const { addCategory } = useVendorStore();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const full = categories.length >= MAX_CATEGORIES;

  async function add() {
    const next = capitalizeFirstLetter(name.trim());
    const error = validate(next, categories);
    if (error) {
      toast.error(error);
      return;
    }
    setBusy(true);
    try {
      await addCategory(next);
      setName('');
      toast.success('Category created');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create category');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Categories"
      subtitle={`${categories.length} of ${MAX_CATEGORIES} used`}
      onClose={onClose}
    >
      <div className="h-1.5 overflow-hidden rounded-full bg-page" aria-hidden>
        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(categories.length / MAX_CATEGORIES) * 100}%` }} />
      </div>
      <ul className="mt-2 divide-y divide-slate-100">
        {categories.map((category) => (
          <CategoryRow key={category.cat_id} category={category} categories={categories} />
        ))}
      </ul>
      {full ? (
        <p className="mt-4 rounded-xl bg-page px-3 py-2 text-sm text-muted">
          You’ve reached the limit of {MAX_CATEGORIES} categories. Rename one to reuse it.
        </p>
      ) : (
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <label className="sr-only" htmlFor="new-category">
            New category name
          </label>
          <input
            id="new-category"
            data-autofocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New category name"
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="inline-flex items-center gap-1 rounded-xl bg-brand px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Icon name="plus" className="h-4 w-4" />
            {busy ? 'Adding…' : 'Add'}
          </button>
        </form>
      )}
    </Modal>
  );
}
