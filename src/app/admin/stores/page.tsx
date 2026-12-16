"use client";

import { useState } from "react";
import { api, errorMessage, type Store } from "@/lib/api";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LoadError, useAsyncData } from "@/components/PageState";
import { ToastView, useToast } from "@/components/Toast";

export default function AdminStoresPage() {
  const { data, state, error, reload } = useAsyncData(async () => {
    const { stores } = await api.stores.list();
    return stores;
  });

  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Store | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<{ id: number; message: string } | null>(null);
  const { toast, showToast, pauseToast, resumeToast } = useToast();

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) {
      setAddError("Store name can't be empty.");
      return;
    }
    setCreating(true);
    try {
      await api.stores.create(name);
      setNewName("");
      setAddError(null);
      await reload();
      showToast(`Added ${name}.`);
    } catch (error) {
      setAddError(errorMessage(error));
    } finally {
      setCreating(false);
    }
  }

  function startEdit(store: Store) {
    setEditingId(store.id);
    setEditName(store.name);
    setEditError(null);
  }

  async function handleRename(e: React.FormEvent) {
    e.preventDefault();
    if (editingId === null) return;
    const name = editName.trim();
    if (!name) {
      setEditError("Store name can't be empty.");
      return;
    }
    setSavingId(editingId);
    try {
      await api.stores.rename(editingId, name);
      setEditingId(null);
      setEditError(null);
      await reload();
      showToast(`Renamed to ${name}.`);
    } catch (error) {
      setEditError(errorMessage(error));
    } finally {
      setSavingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const name = target.name;
    setDeleting(true);
    try {
      await api.stores.remove(target.id);
      setDeleteTarget(null);
      setActionError(null);
      await reload();
      showToast(`Deleted ${name}.`);
    } catch (error) {
      setDeleteTarget(null);
      setActionError({ id: target.id, message: errorMessage(error) });
    } finally {
      setDeleting(false);
    }
  }

  if (state === "loading") {
    return <p className="mt-6 text-sm text-gray-500">Loading stores…</p>;
  }

  if (state === "error") {
    return <LoadError message={error ?? ""} onRetry={() => void reload()} />;
  }

  if (!data) return null;
  const stores = data;

  return (
    <div>
      <form onSubmit={handleCreate} className="flex gap-2">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New store name"
          className="w-64 rounded border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
          aria-label="New store name"
        />
        <button
          type="submit"
          disabled={creating}
          className="rounded bg-accent px-3 py-1.5 text-sm text-white hover:bg-accent-strong disabled:opacity-50"
        >
          {creating ? "Adding…" : "Add store"}
        </button>
      </form>
      {addError && <p className="mt-2 text-sm text-red-600">{addError}</p>}

      <ul className="mt-6 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white shadow-sm">
        {stores.map((store) => (
          <li key={store.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
            {editingId === store.id ? (
              <form onSubmit={handleRename} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="min-w-0 flex-1 rounded border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                  aria-label="Store name"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={savingId === store.id}
                  className="rounded bg-accent px-3 py-1.5 text-sm text-white hover:bg-accent-strong disabled:opacity-50"
                >
                  {savingId === store.id ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                {editError && <span className="text-sm text-red-600">{editError}</span>}
              </form>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{store.name}</span>
                <span className="text-xs text-gray-500">
                  {store.productCount} products · {store.itemCount} items
                </span>
                <span className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(store)}
                  aria-label={`Rename ${store.name}`}
                  className="rounded-full border border-gray-300 bg-white px-3 py-1 text-xs text-gray-700 hover:bg-gray-50"
                >
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setDeleteTarget(store);
                  }}
                  aria-label={`Delete ${store.name}`}
                  className="rounded-full border border-red-200 bg-white px-3 py-1 text-xs text-red-600 hover:bg-red-50"
                >
                  Delete
                </button>
                </span>
                {actionError?.id === store.id && (
                  <span className="w-full text-sm text-red-600 sm:w-auto sm:max-w-72">
                    {actionError.message}
                  </span>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {stores.length === 0 && (
        <p className="mt-4 text-sm text-gray-500">No stores yet. Add your first store above.</p>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete ${deleteTarget.name}?`}
          body="Products and items are kept, but they lose this store and show up under every store."
          confirmLabel="Delete store"
          pending={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
      <ToastView toast={toast} onPause={pauseToast} onResume={resumeToast} />
    </div>
  );
}
