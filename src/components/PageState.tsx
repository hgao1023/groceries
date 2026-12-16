"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, errorMessage } from "@/lib/api";
import { todayYmd, type Ymd } from "@/domain/shared/dates";

export type LoadState = "loading" | "ready" | "error";

export function useToday(): Ymd | null {
  const [today, setToday] = useState<Ymd | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setToday(todayYmd()), 0);
    return () => clearTimeout(timer);
  }, []);
  return today;
}

export function useAsyncData<T>(loader: () => Promise<T>, deps: readonly unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  const reload = useCallback(async () => {
    try {
      const result = await loaderRef.current();
      setData(result);
      setState("ready");
      setError(null);
      setErrorStatus(null);
    } catch (err) {
      setState("error");
      setErrorStatus(err instanceof ApiError ? err.status : null);
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void (async () => reload())();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, state, error, errorStatus, reload };
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mt-6">
      <p className="text-sm text-red-600">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 rounded border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
      >
        Retry
      </button>
    </div>
  );
}
