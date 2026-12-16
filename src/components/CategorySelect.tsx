"use client";

import { CATEGORIES, categoryLabel } from "@/domain/products/categories";

export function CategorySelect({
  id,
  value,
  onChange,
  ariaLabel = "Category",
  emptyLabel = "Category…",
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  emptyLabel?: string;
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
      {CATEGORIES.map((category) => (
        <option key={category} value={category}>
          {categoryLabel(category)}
        </option>
      ))}
    </select>
  );
}
