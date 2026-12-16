"use client";

import { useCallback, useState } from "react";
import { api, errorMessage, type AddItemInput, type AtHomeWarning } from "@/lib/api";
import { todayYmd } from "@/domain/shared/dates";

type PendingConfirm = { payload: AddItemInput; warning: AtHomeWarning; productName: string };

export function useAddToList(options: {
  notify: (message: string) => void;
  onSettled: () => Promise<void>;
  onSuccess?: () => void;
}) {
  const { notify, onSettled, onSuccess } = options;
  const [adding, setAdding] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [errorState, setErrorState] = useState<string | null>(null);

  const add = useCallback(
    async (payload: AddItemInput, productName: string) => {
      setAdding(true);
      setErrorState(null);
      setPendingConfirm(null);
      try {
        const result = await api.items.add({ ...payload, today: todayYmd() });
        if (!result.created) {
          setPendingConfirm({ payload, warning: result.warning, productName });
          return;
        }
        setPendingConfirm(null);
        notify(`Added ${productName} to the list.`);
        onSuccess?.();
        await onSettled();
      } catch (err) {
        setErrorState(errorMessage(err));
      } finally {
        setAdding(false);
      }
    },
    [notify, onSettled, onSuccess],
  );

  const confirmOverride = useCallback(
    async (payload: AddItemInput, productName: string) => {
      if (!pendingConfirm) return;
      setPendingConfirm(null);
      await add({ ...payload, confirm: true }, productName);
    },
    [pendingConfirm, add],
  );

  const cancelConfirm = useCallback(() => setPendingConfirm(null), []);
  const setError = useCallback((message: string | null) => setErrorState(message), []);

  return { add, adding, pendingConfirm, confirmOverride, cancelConfirm, error: errorState, setError };
}

export function AddWarningBanner({
  pendingConfirm,
  onConfirm,
  onCancel,
}: {
  pendingConfirm: { warning: AtHomeWarning };
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-label="Already at home"
      className="mt-2 flex flex-wrap items-center gap-3 rounded border border-amber-200 bg-amber-50 px-3 py-2"
    >
      <span className="text-sm text-amber-800">{pendingConfirm.warning.message}</span>
      <button
        type="button"
        autoFocus
        onClick={onConfirm}
        className="rounded bg-amber-600 px-3 py-1 text-xs text-white hover:bg-amber-700"
      >
        Add anyway
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded border border-gray-300 px-3 py-1 text-xs hover:bg-white"
      >
        Cancel
      </button>
    </div>
  );
}
