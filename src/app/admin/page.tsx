"use client";

import { api, type AdminSummary } from "@/lib/api";
import { LoadError, useAsyncData } from "@/components/PageState";

const modules = [
  {
    href: "/admin/products",
    label: "Products",
    icon: "🥫",
    countKey: "products",
    description: "Names, categories, shelf life, usual store",
  },
  {
    href: "/admin/stores",
    label: "Stores",
    icon: "🏪",
    countKey: "stores",
    description: "The stores you shop at",
  },
  {
    href: "/admin/items",
    label: "Items",
    icon: "🧾",
    countKey: "items",
    description: "Every list and pantry record, including history",
  },
] satisfies Array<{ href: string; label: string; icon: string; countKey: keyof AdminSummary; description: string }>;

export default function AdminHomePage() {
  const { data, state, error, reload } = useAsyncData(async () => {
    const { summary } = await api.admin.summary();
    return summary;
  });

  if (state === "loading") {
    return <p className="mt-6 text-sm text-gray-500">Loading counts…</p>;
  }

  if (state === "error") {
    return <LoadError message={error ?? ""} onRetry={() => void reload()} />;
  }

  if (!data) return null;

  return (
    <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-3">
      {modules.map((module) => (
        <a
          key={module.href}
          href={module.href}
          className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition-colors hover:border-accent"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-50 text-lg"
          >
            {module.icon}
          </span>
          <p className="mt-3 text-2xl font-semibold">{data[module.countKey]}</p>
          <p className="text-sm font-medium">{module.label}</p>
          <p className="mt-1 text-xs text-gray-500">{module.description}</p>
        </a>
      ))}
    </div>
  );
}
