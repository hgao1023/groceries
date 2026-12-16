"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ToastAction = { label: string; onClick: () => void };

export type Toast = {
  message: string;
  kind: "success" | "error";
  action?: ToastAction;
};

export type ToastOptions = {
  kind?: Toast["kind"];
  action?: ToastAction;
  duration?: number;
};

export function useToast(defaultDuration = 5000) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remaining = useRef<number | null>(null);
  const startedAt = useRef(0);

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const runTimer = useCallback(() => {
    clearTimer();
    if (remaining.current === null) return;
    startedAt.current = Date.now();
    timer.current = setTimeout(() => setToast(null), remaining.current);
  }, [clearTimer]);

  const showToast = useCallback(
    (message: string, options?: ToastOptions) => {
      setToast({
        message,
        kind: options?.kind ?? "success",
        action: options?.action,
      });
      remaining.current = options?.duration ?? defaultDuration;
      runTimer();
    },
    [defaultDuration, runTimer],
  );

  const pauseToast = useCallback(() => {
    if (timer.current === null || remaining.current === null) return;
    clearTimer();
    remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
  }, [clearTimer]);

  const resumeToast = useCallback(() => {
    if (toast === null || remaining.current === null || timer.current !== null) return;
    runTimer();
  }, [toast, runTimer]);

  const dismissToast = useCallback(() => {
    clearTimer();
    remaining.current = null;
    setToast(null);
  }, [clearTimer]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { toast, showToast, dismissToast, pauseToast, resumeToast };
}

export function ToastView({
  toast,
  onPause,
  onResume,
}: {
  toast: Toast | null;
  onPause?: () => void;
  onResume?: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={onPause}
      onMouseLeave={onResume}
      className={`fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded px-4 py-2 text-sm text-white shadow-lg ${
        toast.kind === "success" ? "bg-gray-900" : "bg-red-600"
      }`}
    >
      <span>{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={toast.action.onClick}
          className="rounded border border-white/40 px-2 py-0.5 text-xs font-medium hover:bg-white/10"
        >
          {toast.action.label}
        </button>
      )}
    </div>
  );
}
