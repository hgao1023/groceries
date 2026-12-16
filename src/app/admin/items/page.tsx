"use client";

import { useEffect, useState } from "react";
import { api, errorMessage, type ItemView } from "@/lib/api";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LoadError, useAsyncData } from "@/components/PageState";
import { StoreSelect } from "@/components/StoreSelect";
import { ToastView, useToast } from "@/components/Toast";
import { formatYmd, todayYmd } from "@/domain/shared/dates";

const STATE_STYLE: Record<string, string> = {
  TO_BUY: "bg-gray-100 text-gray-600",
  AT_HOME: "bg-emerald-100 text-emerald-700",
  USED: "bg-blue-100 text-blue-700",
  TOSSED: "bg-red-100 text-red-700",
};
const STATE_LABEL: Record<string, string> = {
  TO_BUY: "To buy",
  AT_HOME: "At home",
  USED: "Used up",
  TOSSED: "Tossed",
};

type EditState = {
  note: string;
  storeId: string;
  boughtOn: string;
  useBy: string;
};

type StateFilter = "ALL" | "TO_BUY" | "AT_HOME" | "USED" | "TOSSED";

function editStateOf(item: ItemView): EditState {
  return {
    note: item.note ?? "",
    storeId: item.store === null ? "" : String(item.store.id),
    boughtOn: item.boughtOn ?? "",
    useBy: item.useBy ?? "",
  };
}

function describeRecord(item: ItemView): string {
  if (item.state === "TO_BUY") {
    const since = item.createdAt ? formatYmd(item.createdAt.slice(0, 10)) : "";
    return `On the list${since ? ` since ${since}` : ""}. If it's still on your shopping list, use Remove there instead.`;
  }
  if (item.state === "AT_HOME") {
    return `Bought ${item.boughtOn ? formatYmd(item.boughtOn) : "?"}${
      item.useBy ? `, use by ${formatYmd(item.useBy)}` : ", no use-by date"
    }.`;
  }
  return `Bought ${item.boughtOn ? formatYmd(item.boughtOn) : "?"}, ${
    item.state === "USED" ? "used up" : "tossed"
  } ${item.resolvedOn ? formatYmd(item.resolvedOn) : "?"}.`;
}

export default function AdminItemsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState<StateFilter>("ALL");

  const { data, state, error, reload } = useAsyncData(async () => {
    const [{ items }, { stores }] = await Promise.all([
      api.items.list({ state: "ALL", search, order: "desc" }),
      api.stores.list(),
    ]);
    return { items, stores };
  }, [search]);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ItemView | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<{ id: number; message: string } | null>(null);
  const { toast, showToast, pauseToast, resumeToast } = useToast();

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  function startEdit(item: ItemView) {
    setEditingId(item.id);
    setEdit(editStateOf(item));
    setEditError(null);
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (editingId === null || !edit) return;
    setSavingId(editingId);
    try {
      await api.items.update(editingId, {
        note: edit.note,
        storeId: edit.storeId === "" ? null : Number(edit.storeId),
        ...(edit.boughtOn !== "" ? { boughtOn: edit.boughtOn } : {}),
        ...(edit.useBy !== "" ? { useBy: edit.useBy } : {}),
        today: todayYmd(),
      });
      setEditingId(null);
      setEditError(null);
      await reload();
      const name = data?.items.find((i) => i.id === editingId)?.product.name ?? "record";
      showToast(`Updated ${name} record.`);
    } catch (err) {
      setEditError(errorMessage(err));
    } finally {
      setSavingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const name = target.product.name;
    setDeleting(true);
    try {
      await api.items.deleteRecord(target.id);
      setDeleteTarget(null);
      setActionError(null);
      await reload();
      showToast(`Deleted ${name} record.`);
    } catch (err) {
      setDeleteTarget(null);
      setActionError({ id: target.id, message: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  }

  if (state === "loading") {
    return <p className="mt-6 text-sm text-gray-500">Loading records…</p>;
  }

  if (state === "error") {
    return <LoadError message={error ?? ""} onRetry={() => void reload()} />;
  }

  if (!data) return null;
  const { items, stores } = data;
  const stateCounts: Record<StateFilter, number> = {
    ALL: items.length,
    TO_BUY: items.filter((item) => item.state === "TO_BUY").length,
    AT_HOME: items.filter((item) => item.state === "AT_HOME").length,
    USED: items.filter((item) => item.state === "USED").length,
    TOSSED: items.filter((item) => item.state === "TOSSED").length,
  };
  const visibleItems =
    stateFilter === "ALL" ? items : items.filter((item) => item.state === stateFilter);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search by product name"
          className="w-64 rounded border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
          aria-label="Search records"
        />
        <div
          role="group"
          aria-label="Filter by state"
          className="flex flex-wrap items-center gap-2"
        >
          {(["ALL", "TO_BUY", "AT_HOME", "USED", "TOSSED"] as StateFilter[]).map((option) => {
            const active = stateFilter === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setStateFilter(option)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                  active
                    ? "border-gray-900 bg-gray-900 text-white"
                    : "border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {option === "ALL" ? "All" : STATE_LABEL[option]}
                <span className="ml-1 opacity-60">{stateCounts[option]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <ul className="mt-4 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white shadow-sm">
        {visibleItems.map((item) => {
          const bought = item.state !== "TO_BUY";
          const metaParts = [
            bought && item.boughtOn ? `Bought ${formatYmd(item.boughtOn)}` : "",
            item.useBy
              ? `Use by ${formatYmd(item.useBy)}`
              : bought
                ? "No date"
                : "",
            item.state === "USED" || item.state === "TOSSED"
              ? `${item.state === "USED" ? "Used up" : "Tossed"}${item.resolvedOn ? ` ${formatYmd(item.resolvedOn)}` : ""}`
              : "",
          ].filter(Boolean);
          return (
            <li key={item.id} className="px-4 py-3">
              {editingId === item.id && edit !== null ? (
                <form onSubmit={handleUpdate} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{item.product.name}</span>
                    <input
                      type="text"
                      value={edit.note}
                      onChange={(e) => setEdit({ ...edit, note: e.target.value })}
                      placeholder="Quantity (e.g. 2 lb)"
                      aria-label={`Quantity for ${item.product.name}`}
                      className="w-40 rounded border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                    />
                    <StoreSelect
                      stores={stores}
                      value={edit.storeId}
                      onChange={(storeId) => setEdit({ ...edit, storeId })}
                      emptyLabel="Any store"
                      ariaLabel={`Store for ${item.product.name}`}
                    />
                  </div>
                  {bought && (
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <label className="flex items-center gap-2 text-gray-700">
                        Bought on
                        <input
                          type="date"
                          value={edit.boughtOn}
                          onChange={(e) => setEdit({ ...edit, boughtOn: e.target.value })}
                          aria-label={`Bought-on date for ${item.product.name}`}
                          className="rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-gray-700">
                        Use by
                        <input
                          type="date"
                          value={edit.useBy}
                          onChange={(e) => setEdit({ ...edit, useBy: e.target.value })}
                          aria-label={`Use-by date for ${item.product.name}`}
                          className="rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                        />
                      </label>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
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
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1.2fr)_5rem_minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-x-3">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{item.product.name}</span>
                    {item.note && (
                      <span className="block text-xs text-gray-500">{item.note}</span>
                    )}
                  </span>
                  <span
                    className={`justify-self-start rounded-full px-2 py-0.5 text-xs sm:justify-self-auto ${STATE_STYLE[item.state] ?? "bg-gray-100"}`}
                  >
                    {STATE_LABEL[item.state] ?? item.state}
                  </span>
                  <span className="text-xs text-gray-400">{metaParts.join(" · ")}</span>
                  <span className="text-xs text-gray-400">{item.store?.name ?? ""}</span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-2 sm:justify-self-end">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      aria-label={`Edit ${item.product.name} record (${STATE_LABEL[item.state]})`}
                      className="rounded-full border border-gray-300 bg-white px-3 py-1 text-xs text-gray-700 hover:bg-gray-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionError(null);
                        setDeleteTarget(item);
                      }}
                      aria-label={`Delete ${item.product.name} record (${STATE_LABEL[item.state]})`}
                      className="rounded-full border border-red-200 bg-white px-3 py-1 text-xs text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                    {actionError?.id === item.id && (
                      <span className="w-full text-right text-sm text-red-600">
                        {actionError.message}
                      </span>
                    )}
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {visibleItems.length === 0 && (
        <p className="mt-4 text-sm text-gray-500">
          No records match. Try another search or state.
        </p>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete ${deleteTarget.product.name} record (${
            STATE_LABEL[deleteTarget.state] ?? deleteTarget.state
          })?`}
          body={`${describeRecord(deleteTarget)} This removes the record and its history for good.`}
          confirmLabel="Delete record"
          pending={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
      <ToastView toast={toast} onPause={pauseToast} onResume={resumeToast} />
    </div>
  );
}
