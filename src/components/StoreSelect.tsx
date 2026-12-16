"use client";

import type { Store } from "@/lib/api";

export function StoreSelect({
  id,
  stores,
  value,
  onChange,
  emptyLabel,
  ariaLabel,
}: {
  id?: string;
  stores: Store[];
  value: string;
  onChange: (value: string) => void;
  emptyLabel: string;
  ariaLabel: string;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
      aria-label={ariaLabel}
    >
      <option value="">{emptyLabel}</option>
      {stores.map((store) => (
        <option key={store.id} value={store.id}>
          {store.name}
        </option>
      ))}
    </select>
  );
}
