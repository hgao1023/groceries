"use client";

import { useEffect, useMemo, useState } from "react";
import {
  api,
  errorMessage,
  type AddItemInput,
  type ItemView,
  type Product,
  type Store,
} from "@/lib/api";
import { parseProductInput } from "@/domain/products/validation";
import { AppError } from "@/domain/shared/errors";
import { CATEGORIES, categoryLabel } from "@/domain/products/categories";
import { toNameKey } from "@/domain/shared/naming";
import { formatYmd, todayYmd } from "@/domain/shared/dates";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ToastView, useToast } from "@/components/Toast";
import { LoadError, useAsyncData } from "@/components/PageState";
import { PageHeading } from "@/components/PageHeading";
import { ProductPicture } from "@/components/ProductPicture";
import { CategorySelect } from "@/components/CategorySelect";
import { StoreSelect } from "@/components/StoreSelect";
import { AddWarningBanner, useAddToList } from "@/components/AddToList";

type GroupBy = "category" | "store";

type ListData = { items: ItemView[]; stores: Store[] };

function nameOrder(a: ItemView, b: ItemView): number {
  return a.product.name.localeCompare(b.product.name);
}

export default function ShoppingListPage() {
  const { toast, showToast, dismissToast, pauseToast, resumeToast } = useToast();
  const [storeFilter, setStoreFilter] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>("category");

  const { data, state, error, reload } = useAsyncData<ListData>(
    async () => {
      const [itemsResult, storesResult] = await Promise.all([
        api.items.list({ state: "TO_BUY", storeId: storeFilter ? Number(storeFilter) : undefined }),
        api.stores.list(),
      ]);
      return { items: itemsResult.items, stores: storesResult.stores };
    },
    [storeFilter],
  );

  const [addName, setAddName] = useState("");
  const [addNote, setAddNote] = useState("");
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [newForm, setNewForm] = useState({
    category: "",
    shelfLifeDays: "",
    nonPerishable: false,
    usualStoreId: "",
  });
  const {
    add,
    adding,
    pendingConfirm,
    confirmOverride,
    cancelConfirm,
    error: addError,
    setError: setAddError,
  } = useAddToList({
    notify: showToast,
    onSettled: reload,
    onSuccess: () => {
      setAddName("");
      setAddNote("");
      setNewForm({ category: "", shelfLifeDays: "", nonPerishable: false, usualStoreId: "" });
    },
  });

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editNote, setEditNote] = useState("");
  const [editStoreId, setEditStoreId] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const [removeTarget, setRemoveTarget] = useState<ItemView | null>(null);
  const [removing, setRemoving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (addName.trim() === "") {
        setSuggestions([]);
        return;
      }
      void (async () => {
        try {
          const { products } = await api.products.list({ search: addName });
          setSuggestions(products.slice(0, 6));
        } catch {
          setSuggestions([]);
        }
      })();
    }, 250);
    return () => clearTimeout(timer);
  }, [addName]);

  const exactMatch = useMemo(
    () => suggestions.find((p) => toNameKey(p.name) === toNameKey(addName)) ?? null,
    [suggestions, addName],
  );
  const mightStillBeTyping = suggestions.some(
    (p) => toNameKey(p.name).startsWith(toNameKey(addName)) && addName.trim() !== "",
  );
  const isNewName = addName.trim() !== "" && !exactMatch && !mightStillBeTyping;

  function buildAddPayload(): { payload: AddItemInput; productName: string } | { invalid: string } {
    const name = addName.trim();
    if (!name) return { invalid: "Type what you need first." };
    if (exactMatch) {
      return {
        payload: { productId: exactMatch.id, note: addNote || undefined },
        productName: exactMatch.name,
      };
    }
    try {
      const input = parseProductInput({
        name,
        category: newForm.category,
        shelfLifeDays: newForm.nonPerishable ? null : newForm.shelfLifeDays,
        nonPerishable: newForm.nonPerishable,
        usualStoreId: newForm.usualStoreId === "" ? null : Number(newForm.usualStoreId),
      });
      return { payload: { product: input, note: addNote || undefined }, productName: input.name };
    } catch (error) {
      return { invalid: error instanceof AppError ? error.message : "Invalid product." };
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    const built = buildAddPayload();
    if ("invalid" in built) {
      setAddError(built.invalid);
      return;
    }
    await add(built.payload, built.productName);
  }

  async function handleAddAnyway() {
    setAddError(null);
    const built = buildAddPayload();
    if ("invalid" in built) {
      setAddError(built.invalid);
      return;
    }
    await confirmOverride(built.payload, built.productName);
  }

  async function handleSuggestionClick(product: Product) {
    setAddError(null);
    await add({ productId: product.id, note: addNote || undefined }, product.name);
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (editingId === null || !data) return;
    const name = data.items.find((item) => item.id === editingId)?.product.name ?? "Item";
    setSavingId(editingId);
    try {
      await api.items.update(editingId, {
        note: editNote,
        storeId: editStoreId === "" ? null : Number(editStoreId),
      });
      setEditingId(null);
      setEditError(null);
      showToast(`Updated ${name}.`);
      await reload();
    } catch (error) {
      setEditError(errorMessage(error));
    } finally {
      setSavingId(null);
    }
  }

  async function handleRemove() {
    if (!removeTarget) return;
    const name = removeTarget.product.name;
    setRemoving(true);
    try {
      await api.items.remove(removeTarget.id);
      setRemoveTarget(null);
      setRowError(null);
      showToast(`Removed ${name} from the list.`);
      await reload();
    } catch (error) {
      setRemoveTarget(null);
      setRowError(errorMessage(error));
    } finally {
      setRemoving(false);
    }
  }

  function startEdit(item: ItemView) {
    setEditingId(item.id);
    setEditNote(item.note ?? "");
    setEditStoreId(item.store === null ? "" : String(item.store.id));
    setEditError(null);
  }

  const [tickingId, setTickingId] = useState<number | null>(null);

  async function handleUndo(id: number, name: string) {
    try {
      await api.items.untick(id);
      await reload();
      showToast(`${name} is back on the list.`);
    } catch (error) {
      setRowError(errorMessage(error));
    }
  }

  async function handleTick(item: ItemView) {
    const name = item.product.name;
    setTickingId(item.id);
    try {
      const result = await api.items.tick(item.id, todayYmd());
      await reload();
      const useByPart = result.useBy ? ` Use by ${formatYmd(result.useBy)} (estimate).` : "";
      showToast(`${name} is in the pantry.${useByPart}`, {
        duration: 6000,
        action: {
          label: "Undo",
          onClick: () => {
            dismissToast();
            void handleUndo(item.id, name);
          },
        },
      });
    } catch (error) {
      setRowError(errorMessage(error));
    } finally {
      setTickingId(null);
    }
  }

  const groups = useMemo(() => {
    if (!data) return [];
    const { items, stores } = data;
    if (groupBy === "category") {
      return CATEGORIES.map((category) => ({
        key: category,
        label: categoryLabel(category),
        items: items.filter((item) => item.product.category === category).sort(nameOrder),
      })).filter((group) => group.items.length > 0);
    }
    const storeGroups = stores.map((store) => ({
      key: `store-${store.id}`,
      label: store.name,
      items: items.filter((item) => item.store?.id === store.id).sort(nameOrder),
    }));
    storeGroups.push({
      key: "no-store",
      label: "Any store",
      items: items.filter((item) => item.store === null).sort(nameOrder),
    });
    return storeGroups.filter((group) => group.items.length > 0);
  }, [groupBy, data]);

  if (state === "loading") {
    return <p className="mt-6 text-sm text-gray-500">Loading the list…</p>;
  }

  if (state === "error") {
    return <LoadError message={error ?? ""} onRetry={() => void reload()} />;
  }

  if (!data) return null;

  const { items, stores } = data;
  const storeCount = new Set(items.filter((item) => item.store).map((item) => item.store!.name))
    .size;

  return (
    <div>
      <PageHeading
        title="Shopping list"
        line={`${items.length} ${items.length === 1 ? "thing" : "things"} to buy, ${storeCount} ${
          storeCount === 1 ? "store" : "stores"
        }`}
      />
      <form onSubmit={handleAdd} className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={addName}
            onChange={(e) => {
              setAddName(e.target.value);
              setAddError(null);
              cancelConfirm();
            }}
            placeholder="What do you need?"
            className="w-52 rounded border border-gray-300 px-2.5 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
            aria-label="Product name"
            autoComplete="off"
          />
          <input
            type="text"
            value={addNote}
            onChange={(e) => {
              setAddNote(e.target.value);
              setAddError(null);
            }}
            placeholder="Note (e.g. 2 lb)"
            className="w-36 rounded border border-gray-300 px-2.5 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
            aria-label="Note"
          />
          <button
            type="submit"
            disabled={adding}
            className="rounded bg-accent px-3 py-1.5 text-sm text-white hover:bg-accent-strong disabled:opacity-50"
          >
            {adding ? "Adding…" : "Add to list"}
          </button>
        </div>

        {addName.trim() !== "" && suggestions.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-gray-500">Existing:</span>
            {suggestions.map((product) =>
              product.onList ? (
                <span
                  key={product.id}
                  className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-400"
                >
                  {product.name} — already on the list
                </span>
              ) : (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => void handleSuggestionClick(product)}
                  className="rounded-full border border-gray-300 px-2 py-0.5 hover:bg-gray-50"
                >
                  Add {product.name}
                </button>
              ),
            )}
          </div>
        )}

        {isNewName && (
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2 text-sm">
            <span className="text-xs text-gray-500">
              New product — needs a category and a shelf life:
            </span>
            <CategorySelect
              value={newForm.category}
              onChange={(category) => {
                setAddError(null);
                setNewForm({ ...newForm, category });
              }}
            />
            <label
              htmlFor="new-nonPerishable"
              className="flex items-center gap-2 text-sm text-gray-700"
            >
              <input
                type="checkbox"
                id="new-nonPerishable"
                checked={newForm.nonPerishable}
                onChange={(e) => {
                  setAddError(null);
                  setNewForm({ ...newForm, nonPerishable: e.target.checked });
                }}
              />
              Doesn&apos;t go bad
            </label>
            {!newForm.nonPerishable && (
              <label className="flex items-center gap-2 text-sm text-gray-700">
                Keeps (days)
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={newForm.shelfLifeDays}
                  onChange={(e) => {
                    setAddError(null);
                    setNewForm({ ...newForm, shelfLifeDays: e.target.value });
                  }}
                  className="w-16 rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                  aria-label="Shelf life in days"
                />
              </label>
            )}
            <StoreSelect
              stores={stores}
              value={newForm.usualStoreId}
              onChange={(usualStoreId) => {
                setAddError(null);
                setNewForm({ ...newForm, usualStoreId });
              }}
              emptyLabel="No usual store"
              ariaLabel="Usual store"
            />
          </div>
        )}

        {addError && <p className="mt-2 text-sm text-red-600">{addError}</p>}

        {pendingConfirm && (
          <AddWarningBanner
            pendingConfirm={pendingConfirm}
            onConfirm={() => void handleAddAnyway()}
            onCancel={cancelConfirm}
          />
        )}
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter by store" className="flex flex-wrap items-center gap-2">
          {[
            { value: "", label: "All stores" },
            ...stores.map((store) => ({ value: String(store.id), label: store.name })),
          ].map((option) => {
            const active = storeFilter === option.value;
            return (
              <button
                key={option.label}
                type="button"
                onClick={() => setStoreFilter(option.value)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                  active
                    ? "border-gray-900 bg-gray-900 text-white"
                    : "border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <div
          role="group"
          aria-label="Group by"
          className="flex overflow-hidden rounded-full border border-gray-300 text-xs"
        >
          {(["category", "store"] as GroupBy[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setGroupBy(option)}
              aria-pressed={groupBy === option}
              className={`px-3 py-1 capitalize transition-colors ${
                groupBy === option
                  ? "bg-gray-900 font-medium text-white"
                  : "bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              By {option}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <section key={group.key}>
            <h2 className="text-sm font-semibold text-gray-700">
              {group.label}
              <span className="ml-2 text-xs font-normal text-gray-400">{group.items.length}</span>
            </h2>
            <ul className="mt-2 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white shadow-sm">
              {group.items.map((item) => (
                <li key={item.id} className="px-4 py-2.5">
                  {editingId === item.id ? (
                    <form onSubmit={handleUpdate} className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{item.product.name}</span>
                      <input
                        type="text"
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        placeholder="Note (e.g. 2 lb)"
                        className="w-40 rounded border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                        aria-label={`Note for ${item.product.name}`}
                        autoFocus
                      />
                      <StoreSelect
                        stores={stores}
                        value={editStoreId}
                        onChange={setEditStoreId}
                        emptyLabel="Any store"
                        ariaLabel={`Store for ${item.product.name}`}
                      />
                      <button
                        type="submit"
                        disabled={savingId === item.id}
                        className="rounded bg-accent px-3 py-1.5 text-sm text-white hover:bg-accent-strong disabled:opacity-50"
                      >
                        {savingId === item.id ? "Saving…" : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
                      >
                        Cancel
                      </button>
                      {editError && <span className="text-sm text-red-600">{editError}</span>}
                    </form>
                  ) : (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleTick(item)}
                        disabled={tickingId === item.id}
                        aria-label={`Got it — ${item.product.name}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-300 text-gray-400 transition-colors hover:border-accent hover:bg-accent hover:text-white disabled:opacity-50"
                      >
                        {tickingId === item.id ? "…" : "✓"}
                      </button>
                      <ProductPicture product={item.product} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">
                          {item.product.name}
                        </span>
                        {(item.note || (groupBy === "category" && item.store)) && (
                          <span className="block truncate text-xs text-gray-500">
                            {[item.note, groupBy === "category" ? item.store?.name : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </span>
                      <span className="flex shrink-0 gap-3">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label={`Edit ${item.product.name}`}
                          className="text-xs text-gray-500 hover:text-gray-900 hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRowError(null);
                            setRemoveTarget(item);
                          }}
                          aria-label={`Remove ${item.product.name}`}
                          className="text-xs text-gray-500 hover:text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {rowError && (
        <p className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {rowError}
        </p>
      )}

      {items.length === 0 && (
        <p className="mt-4 text-sm text-gray-500">
          Nothing on the list{storeFilter ? " for this store" : ""}. Add something above.
        </p>
      )}

      {removeTarget && (
        <ConfirmDialog
          title={`Remove ${removeTarget.product.name}?`}
          body="This takes it off the list. Nothing was bought."
          confirmLabel="Remove"
          pending={removing}
          onConfirm={handleRemove}
          onCancel={() => setRemoveTarget(null)}
        />
      )}

      <ToastView toast={toast} onPause={pauseToast} onResume={resumeToast} />
    </div>
  );
}
