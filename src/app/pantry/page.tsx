"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { api, type ItemView } from "@/lib/api";
import { CATEGORIES, categoryLabel } from "@/domain/products/categories";
import {
  daysLeftYmd,
  daysTone,
  describeDaysLeft,
  EAT_FIRST_DAYS,
  formatYmd,
  type DaysTone,
} from "@/domain/shared/dates";
import { LoadError, useAsyncData, useToday } from "@/components/PageState";
import { PageHeading } from "@/components/PageHeading";
import { ProductPicture } from "@/components/ProductPicture";

type GroupMode = "date" | "category" | "store";

const GROUP_TONE: Record<string, string | undefined> = {
  past: "text-danger",
  soon: "text-warn",
  later: "text-good",
};

const PILL: Record<DaysTone, string> = {
  danger: "bg-red-50 text-danger",
  warn: "bg-amber-50 text-warn",
  good: "bg-green-50 text-good",
};

function dateGroupOf(item: ItemView, today: string): string {
  if (item.useBy === null) return "none";
  const days = daysLeftYmd(item.useBy, today);
  if (days < 0) return "past";
  if (days <= EAT_FIRST_DAYS) return "soon";
  return "later";
}

function useByOrder(a: ItemView, b: ItemView): number {
  if (a.useBy === null && b.useBy === null) {
    return a.product.name.localeCompare(b.product.name);
  }
  if (a.useBy === null) return 1;
  if (b.useBy === null) return -1;
  const byDate = a.useBy.localeCompare(b.useBy);
  return byDate !== 0 ? byDate : a.product.name.localeCompare(b.product.name);
}

export default function PantryPage() {
  const [groupMode, setGroupMode] = useState<GroupMode>("date");

  const { data, state, error, reload } = useAsyncData(async () => {
    const [{ items }, { stores }] = await Promise.all([
      api.items.list({ state: "AT_HOME" }),
      api.stores.list(),
    ]);
    return { items, stores };
  });

  const today = useToday();

  const groups = useMemo(() => {
    if (!data || today === null) return [];
    const { items, stores } = data;
    if (groupMode === "category") {
      return CATEGORIES.map((category) => ({
        key: category,
        label: categoryLabel(category),
        items: items.filter((item) => item.product.category === category).sort(useByOrder),
      })).filter((group) => group.items.length > 0);
    }
    if (groupMode === "store") {
      const storeGroups = stores.map((store) => ({
        key: `store-${store.id}`,
        label: store.name,
        items: items.filter((item) => item.store?.id === store.id).sort(useByOrder),
      }));
      storeGroups.push({
        key: "no-store",
        label: "Any store",
        items: items.filter((item) => item.store === null).sort(useByOrder),
      });
      return storeGroups.filter((group) => group.items.length > 0);
    }
    const byKey = new Map<string, ItemView[]>();
    for (const item of items) {
      const key = dateGroupOf(item, today);
      byKey.set(key, [...(byKey.get(key) ?? []), item]);
    }
    const order: Array<[string, string]> = [
      ["past", "Past date"],
      ["soon", "Eat first"],
      ["later", "Later"],
      ["none", "No date"],
    ];
    return order
      .map(([key, label]) => ({
        key,
        label,
        items: (byKey.get(key) ?? []).sort(useByOrder),
      }))
      .filter((group) => group.items.length > 0);
  }, [data, groupMode, today]);

  if (state === "loading" || today === null) {
    return <p className="mt-6 text-sm text-gray-500">Loading the pantry…</p>;
  }

  if (state === "error") {
    return <LoadError message={error ?? ""} onRetry={() => void reload()} />;
  }

  if (!data) return null;

  const { items } = data;
  const eatFirstCount = items.filter((item) => {
    if (item.useBy === null || today === null) return false;
    return daysLeftYmd(item.useBy, today) <= EAT_FIRST_DAYS;
  }).length;

  return (
    <div>
      <PageHeading
        title="At home"
        line={`${items.length} ${items.length === 1 ? "thing" : "things"} at home, ${eatFirstCount} ${
          eatFirstCount === 1 ? "needs" : "need"
        } eating first`}
      />
      <div className="flex justify-end">
        <div
          role="group"
          aria-label="Group by"
          className="flex overflow-hidden rounded-full border border-gray-300 text-xs"
        >
          {(["date", "category", "store"] as GroupMode[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setGroupMode(option)}
              aria-pressed={groupMode === option}
              className={`px-3 py-1 capitalize transition-colors ${
                groupMode === option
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
            <h2
              className={`text-sm font-semibold ${GROUP_TONE[group.key] ?? "text-gray-700"}`}
            >
              {group.label}
              <span className="ml-2 text-xs font-normal text-gray-400">{group.items.length}</span>
            </h2>
            <ul className="mt-2 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white shadow-sm">
              {group.items.map((item) => {
                const days = item.useBy === null ? null : daysLeftYmd(item.useBy, today);
                return (
                  <li key={item.id}>
                    <Link
                      href={`/pantry/${item.id}`}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-gray-50"
                    >
                      <ProductPicture product={item.product} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold">{item.product.name}</span>
                          {days !== null && (
                            <span
                              className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs ${PILL[daysTone(days) ?? "good"]}`}
                            >
                              {describeDaysLeft(days)}
                            </span>
                          )}
                        </div>
                        <span className="block truncate text-xs text-gray-400">
                          {item.useBy
                            ? `Use by ${formatYmd(item.useBy)}`
                            : "No date"}
                          {item.store ? ` · ${item.store.name}` : ""}
                        </span>
                        {item.note && (
                          <span className="block truncate text-xs text-gray-500">{item.note}</span>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {items.length === 0 && (
        <p className="mt-4 text-sm text-gray-500">
          Nothing at home right now. Tick items off the list when you buy them.
        </p>
      )}
    </div>
  );
}
