"use client";

import { useEffect, useState } from "react";
import { api, errorMessage, type Product } from "@/lib/api";
import { parseProductInput } from "@/domain/products/validation";
import { AppError } from "@/domain/shared/errors";
import { categoryLabel } from "@/domain/products/categories";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LoadError, useAsyncData } from "@/components/PageState";
import { CategorySelect } from "@/components/CategorySelect";
import { StoreSelect } from "@/components/StoreSelect";
import { ProductPicture } from "@/components/ProductPicture";
import { ToastView, useToast } from "@/components/Toast";

type FormValue = {
  name: string;
  category: string;
  shelfLifeDays: string;
  nonPerishable: boolean;
  usualStoreId: string;
};

const emptyForm: FormValue = {
  name: "",
  category: "",
  shelfLifeDays: "",
  nonPerishable: false,
  usualStoreId: "",
};

function toPayload(form: FormValue) {
  return {
    name: form.name,
    category: form.category,
    shelfLifeDays: form.nonPerishable ? null : form.shelfLifeDays,
    nonPerishable: form.nonPerishable,
    usualStoreId: form.usualStoreId === "" ? null : Number(form.usualStoreId),
  };
}

export default function AdminProductsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [usualStoreFilter, setUsualStoreFilter] = useState("");

  const { data, state, error, reload } = useAsyncData(
    async () => {
      const [productsResult, storesResult] = await Promise.all([
        api.products.list({
          search,
          category: categoryFilter || undefined,
          usualStoreId: usualStoreFilter || undefined,
        }),
        api.stores.list(),
      ]);
      return { products: productsResult.products, stores: storesResult.stores };
    },
    [search, categoryFilter, usualStoreFilter],
  );

  const [form, setForm] = useState<FormValue>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<FormValue>(emptyForm);
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<{ id: number; message: string } | null>(null);
  const { toast, showToast, pauseToast, resumeToast } = useToast();

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  async function submitProduct(formValue: FormValue, setFormError: (m: string | null) => void) {
    const payload = toPayload(formValue);
    let input;
    try {
      input = parseProductInput(payload);
    } catch (err) {
      setFormError(err instanceof AppError ? err.message : "Invalid product.");
      return null;
    }
    setFormError(null);
    return input;
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const input = await submitProduct(form, setFormError);
    if (!input) return;
    setSaving(true);
    try {
      await api.products.create(input);
      setForm(emptyForm);
      await reload();
      showToast(`Added ${input.name}.`);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function startEdit(product: Product) {
    setEditingId(product.id);
    setEditForm({
      name: product.name,
      category: product.category,
      shelfLifeDays: product.shelfLifeDays === null ? "" : String(product.shelfLifeDays),
      nonPerishable: product.nonPerishable,
      usualStoreId: product.usualStore === null ? "" : String(product.usualStore.id),
    });
    setEditError(null);
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (editingId === null) return;
    const input = await submitProduct(editForm, setEditError);
    if (!input) return;
    setSaving(true);
    try {
      await api.products.update(editingId, input);
      setEditingId(null);
      await reload();
      showToast(`Updated ${input.name}.`);
    } catch (err) {
      setEditError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const name = target.name;
    setDeleting(true);
    try {
      await api.products.remove(target.id);
      setDeleteTarget(null);
      setActionError(null);
      await reload();
      showToast(`Deleted ${name}.`);
    } catch (err) {
      setDeleteTarget(null);
      setActionError({ id: target.id, message: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  }

  function formFields(
    value: FormValue,
    setValue: (value: FormValue) => void,
    formError: string | null,
    idPrefix: string,
  ) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            id={`${idPrefix}-name`}
            value={value.name}
            onChange={(e) => setValue({ ...value, name: e.target.value })}
            placeholder="Product name"
            className="w-44 rounded border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
            aria-label="Product name"
          />
          <CategorySelect
            id={`${idPrefix}-category`}
            value={value.category}
            onChange={(category) => setValue({ ...value, category })}
          />
          <StoreSelect
            id={`${idPrefix}-usualStore`}
            stores={data?.stores ?? []}
            value={value.usualStoreId}
            onChange={(usualStoreId) => setValue({ ...value, usualStoreId })}
            emptyLabel="No usual store"
            ariaLabel="Usual store"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor={`${idPrefix}-nonPerishable`}
            className="flex items-center gap-2 text-sm text-gray-700"
          >
            <input
              type="checkbox"
              id={`${idPrefix}-nonPerishable`}
              checked={value.nonPerishable}
              onChange={(e) => setValue({ ...value, nonPerishable: e.target.checked })}
            />
            Doesn&apos;t go bad
          </label>
          {!value.nonPerishable && (
            <label
              htmlFor={`${idPrefix}-shelfLifeDays`}
              className="flex items-center gap-2 text-sm text-gray-700"
            >
              Shelf life (days)
              <input
                type="number"
                id={`${idPrefix}-shelfLifeDays`}
                min={1}
                max={999}
                value={value.shelfLifeDays}
                onChange={(e) => setValue({ ...value, shelfLifeDays: e.target.value })}
                className="w-20 rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
              />
            </label>
          )}
        </div>
        {formError && <p className="text-sm text-red-600">{formError}</p>}
      </div>
    );
  }

  if (state === "loading") {
    return <p className="mt-6 text-sm text-gray-500">Loading products…</p>;
  }

  if (state === "error") {
    return <LoadError message={error ?? ""} onRetry={() => void reload()} />;
  }

  if (!data) return null;

  const { products } = data;

  return (
    <div>
      <form onSubmit={handleCreate} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        {formFields(form, setForm, formError, "new")}
        <button
          type="submit"
          disabled={saving}
          className="mt-3 rounded bg-accent px-3 py-1.5 text-sm text-white hover:bg-accent-strong disabled:opacity-50"
        >
          {saving ? "Saving…" : "Add product"}
        </button>
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search by name"
          className="w-56 rounded border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
          aria-label="Search products"
        />
        <CategorySelect
          value={categoryFilter}
          onChange={setCategoryFilter}
          ariaLabel="Filter by category"
          emptyLabel="All categories"
        />
        <select
          value={usualStoreFilter}
          onChange={(e) => setUsualStoreFilter(e.target.value)}
          className="rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
          aria-label="Filter by usual store"
        >
          <option value="">All usual stores</option>
          {(data?.stores ?? []).map((store) => (
            <option key={store.id} value={String(store.id)}>
              {store.name}
            </option>
          ))}
          <option value="none">No usual store</option>
        </select>
      </div>

      <ul className="mt-4 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white shadow-sm">
        {products.map((product) => (
          <li key={product.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
            {editingId === product.id ? (
              <form onSubmit={handleUpdate} className="flex-1">
                {formFields(editForm, setEditForm, editError, `edit-${product.id}`)}
                <div className="mt-2 flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded bg-accent px-3 py-1.5 text-sm text-white hover:bg-accent-strong disabled:opacity-50"
                  >
                    {saving ? "Saving…" : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <ProductPicture product={product} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium">{product.name}</span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      {categoryLabel(product.category)}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        product.shelfLifeSource === "ADJUSTED"
                          ? "bg-amber-50 text-warn"
                          : "bg-gray-100 text-gray-500"
                      }`}
                    >
                      {product.shelfLifeSource === "ADJUSTED" ? "adjusted" : "typical"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {product.nonPerishable
                      ? "Doesn't go bad"
                      : `Keeps ${product.shelfLifeDays} day${product.shelfLifeDays === 1 ? "" : "s"}`}
                    {" · "}
                    {product.usualStore ? product.usualStore.name : "no usual store"}
                    {" · "}
                    bought {product.boughtCount}
                    {product.boughtCount === 1 ? " time" : " times"} · tossed {product.tossedCount}
                  </p>
                </div>
                <span className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(product)}
                  aria-label={`Edit ${product.name}`}
                  className="rounded-full border border-gray-300 bg-white px-3 py-1 text-xs text-gray-700 hover:bg-gray-50"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setDeleteTarget(product);
                  }}
                  aria-label={`Delete ${product.name}`}
                  className="rounded-full border border-red-200 bg-white px-3 py-1 text-xs text-red-600 hover:bg-red-50"
                >
                  Delete
                </button>
                </span>
                {actionError?.id === product.id && (
                  <span className="w-full text-sm text-red-600 sm:w-auto sm:max-w-72">
                    {actionError.message}
                  </span>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {products.length === 0 && (
        <p className="mt-4 text-sm text-gray-500">
          No products match. Try another search or category.
        </p>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete ${deleteTarget.name}?`}
          body="This can't be undone. Products that have been bought before can't be deleted."
          confirmLabel="Delete product"
          pending={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
      <ToastView toast={toast} onPause={pauseToast} onResume={resumeToast} />
    </div>
  );
}
