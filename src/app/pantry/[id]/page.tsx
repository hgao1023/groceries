"use client";

import Link from "next/link";
import { Suspense, use, useState } from "react";
import { api, errorMessage, type ItemView, type Product } from "@/lib/api";
import { categoryLabel } from "@/domain/products/categories";
import {
  daysBetweenYmd,
  daysLeftYmd,
  daysTone,
  describeDaysLeft,
  formatYmd,
  todayYmd,
} from "@/domain/shared/dates";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LoadError, useAsyncData, useToday } from "@/components/PageState";
import { ProductPicture } from "@/components/ProductPicture";
import { ToastView, useToast, type ToastOptions } from "@/components/Toast";

const STATE_LABEL: Record<string, string> = {
  TO_BUY: "On the list",
  AT_HOME: "At home",
  USED: "Used up",
  TOSSED: "Tossed",
};

const PILL: Record<string, string> = {
  danger: "bg-red-50 text-danger",
  warn: "bg-amber-50 text-warn",
  good: "bg-green-50 text-good",
};

export default function PantryItemPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={<p className="mt-6 text-sm text-gray-500">Loading…</p>}
    >
      <PantryItemContent params={params} />
    </Suspense>
  );
}

function PantryItemContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const itemId = Number(id);

  const { toast, showToast, pauseToast, resumeToast } = useToast();
  const { data, state, error, errorStatus, reload } = useAsyncData(async () => {
    const { item } = await api.items.get(itemId);
    const { product } = await api.products.get(item.product.id);
    const { items: onListItems } = await api.items.list({ state: "TO_BUY" });
    return { item, product, onListItems };
  }, [itemId]);
  const today = useToday();

  const [packageDate, setPackageDate] = useState("");
  const [keepDays, setKeepDays] = useState("");
  const [buyAgain, setBuyAgain] = useState(false);
  const [ending, setEnding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tossTarget, setTossTarget] = useState<{ item: ItemView; kept: number } | null>(null);

  async function run(
    fn: () => Promise<string | { message: string; toast?: ToastOptions }>,
  ): Promise<void> {
    setActionError(null);
    try {
      const result = await fn();
      await reload();
      if (typeof result === "string") {
        showToast(result);
      } else {
        showToast(result.message, result.toast);
      }
    } catch (err) {
      setActionError(errorMessage(err));
    }
  }

  function savePackageDate(item: ItemView) {
    if (packageDate === "") {
      setActionError("Pick the date printed on the package.");
      return;
    }
    void run(async () => {
      await api.items.setDate(item.id, packageDate);
      return `Use-by set to ${formatYmd(packageDate)}.`;
    });
  }

  function saveKeepDays(product: Product) {
    const days = Number(keepDays);
    if (!Number.isInteger(days) || days < 1 || days > 999) {
      setActionError("Days must be between 1 and 999.");
      return;
    }
    void run(async () => {
      await api.products.update(product.id, {
        name: product.name,
        category: product.category,
        shelfLifeDays: days,
        nonPerishable: false,
        usualStoreId: product.usualStore === null ? null : product.usualStore.id,
      });
      return `${product.name} will keep ${days} day${days === 1 ? "" : "s"} from now on.`;
    });
  }

  function putBack(item: ItemView) {
    void run(async () => {
      await api.items.untick(item.id);
      return `${item.product.name} is back on the list.`;
    });
  }

  function addToList(item: ItemView) {
    void run(async () => {
      await api.items.add({
        productId: item.product.id,
        storeId: item.store === null ? null : item.store.id,
        confirm: true,
        today: todayYmd(),
      });
      return `${item.product.name} is back on the list.`;
    });
  }

  function moveBackHome(item: ItemView) {
    void run(async () => {
      await api.items.reopen(item.id);
      return `${item.product.name} is back at home.`;
    });
  }

  function endItem(
    item: ItemView,
    end: "USED" | "TOSSED",
    adjustShelfLife = false,
    keptDays: number | null = null,
  ) {
    setEnding(true);
    void run(async () => {
      const result = await api.items.end(item.id, {
        end,
        today: todayYmd(),
        buyAgain: buyAgain && !productOnList,
        adjustShelfLife,
      });
      const ended = end === "USED" ? "used up" : "tossed";
      if (result.alreadyOnList) {
        return `${item.product.name} ${ended} — already on the list.`;
      }
      const message =
        keptDays !== null
          ? `${item.product.name} tossed — it will keep ${keptDays} day${
              keptDays === 1 ? "" : "s"
            } from now on.`
          : result.newItem
            ? `${item.product.name} ${ended} — added to the list.`
            : productOnList
              ? `${item.product.name} ${ended} — already on the list.`
              : `${item.product.name} ${ended}.`;
      if (result.newItem || productOnList) return message;
      return {
        message,
        toast: {
          duration: 6000,
          action: { label: "Add to list", onClick: () => void addToList(item) },
        },
      };
    }).finally(() => {
      setEnding(false);
      setBuyAgain(false);
    });
  }

  function handleToss(item: ItemView, product: Product) {
    const today = todayYmd();
    const kept =
      item.boughtOn !== null && item.useBy !== null && daysLeftYmd(item.useBy, today) > 0
        ? daysBetweenYmd(item.boughtOn, today)
        : null;
    if (kept !== null && kept >= 1 && product.shelfLifeDays !== null && kept < product.shelfLifeDays) {
      setTossTarget({ item, kept });
      return;
    }
    endItem(item, "TOSSED");
  }

  if (state === "loading") {
    return <p className="mt-6 text-sm text-gray-500">Loading…</p>;
  }

  if (state === "error") {
    if (errorStatus === 404) {
      return (
        <div className="mt-6">
          <p className="text-sm text-red-600">{error}</p>
          <Link
            href="/pantry"
            className="mt-2 inline-block rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            ← Back to at home
          </Link>
        </div>
      );
    }
    return <LoadError message={error ?? ""} onRetry={() => void reload()} />;
  }

  if (!data || Number.isNaN(itemId)) return null;

  const { item, product, onListItems } = data;
  const productOnList = onListItems.some((i) => i.product.id === item.product.id);
  const daysLeft =
    item.state !== "AT_HOME" || item.useBy === null || today === null
      ? null
      : daysLeftYmd(item.useBy, today);
  const source =
    item.useBy === null
      ? product.nonPerishable
        ? "No date — it doesn't go bad"
        : "No date"
      : item.useBySource === "PACKAGE"
        ? "Set by you"
        : "Estimate from its usual keep";

  return (
    <div>
      <Link href="/pantry" className="text-sm text-gray-500 hover:text-gray-900">
        ← Back to at home
      </Link>

      <div className="mt-3 flex items-center gap-3">
        <ProductPicture product={item.product} size="md" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{item.product.name}</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            {categoryLabel(item.product.category)} · {STATE_LABEL[item.state]}
          </p>
        </div>
        {daysLeft !== null && (
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${PILL[daysTone(daysLeft) ?? "good"]}`}
          >
            {describeDaysLeft(daysLeft)}
          </span>
        )}
      </div>

      <dl className="mt-4 space-y-2 rounded-2xl border border-gray-200 bg-white p-4 text-sm shadow-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-gray-500">Bought at</dt>
          <dd>{item.store ? item.store.name : "Any store"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-500">Bought on</dt>
          <dd>{item.boughtOn ? formatYmd(item.boughtOn) : "—"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-500">Use by</dt>
          <dd>{item.useBy ? formatYmd(item.useBy) : "—"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-500">Date from</dt>
          <dd>{source}</dd>
        </div>
        {item.note && (
          <div className="flex justify-between gap-4">
            <dt className="text-gray-500">Note</dt>
            <dd>{item.note}</dd>
          </div>
        )}
        {item.resolvedOn && (
          <div className="flex justify-between gap-4">
            <dt className="text-gray-500">{item.state === "USED" ? "Used up on" : "Tossed on"}</dt>
            <dd>{formatYmd(item.resolvedOn)}</dd>
          </div>
        )}
      </dl>

      {actionError && (
        <p className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {actionError}
        </p>
      )}

      {item.state === "AT_HOME" && (
        <>
          {item.useBy !== null && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                savePackageDate(item);
              }}
              className="mt-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
            >
              <label
                htmlFor="package-date"
                className="block text-sm font-medium text-gray-700"
              >
                Date on the package (or any date you choose)
              </label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="date"
                  id="package-date"
                  min={item.boughtOn ?? undefined}
                  value={packageDate === "" ? item.useBy : packageDate}
                  onChange={(e) => setPackageDate(e.target.value)}
                  className="rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded bg-accent px-3 py-1.5 text-sm text-white hover:bg-accent-strong"
                >
                  Use this date
                </button>
              </div>
            </form>
          )}

          {!product.nonPerishable && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveKeepDays(product);
              }}
              className="mt-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
            >
              <label htmlFor="keep-days" className="block text-sm font-medium text-gray-700">
                How many days it keeps (remembered for next time)
              </label>
              <p className="mt-1 text-xs text-gray-500">
                Now: {product.shelfLifeDays} day{product.shelfLifeDays === 1 ? "" : "s"}
                {product.shelfLifeSource === "ADJUSTED" ? " (adjusted from what you learned)" : ""}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  id="keep-days"
                  min={1}
                  max={999}
                  value={keepDays}
                  onChange={(e) => setKeepDays(e.target.value)}
                  placeholder={product.shelfLifeDays === null ? "" : String(product.shelfLifeDays)}
                  className="w-20 rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-gray-900 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded bg-accent px-3 py-1.5 text-sm text-white hover:bg-accent-strong"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="mt-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-sm font-medium text-gray-700">Done with it?</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={buyAgain && !productOnList}
                  disabled={productOnList}
                  onChange={(e) => setBuyAgain(e.target.checked)}
                />
                Buy it again — adds it back to the list when you press Used up
                or Tossed
                {productOnList && (
                  <span className="text-xs text-gray-400">(already on the list)</span>
                )}
              </label>
              <button
                type="button"
                disabled={ending}
                onClick={() => endItem(item, "USED")}
                className="rounded bg-accent px-3 py-1.5 text-sm text-white hover:bg-accent-strong disabled:opacity-50"
              >
                Used up
              </button>
              <button
                type="button"
                disabled={ending}
                onClick={() => handleToss(item, product)}
                className="rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Tossed
              </button>
            </div>
            <p className="mt-3 text-sm text-gray-500">
              Bought by mistake?{" "}
              <button
                type="button"
                onClick={() => putBack(item)}
                className="rounded text-sm text-gray-600 underline hover:text-gray-900"
              >
                Put back on the list
              </button>
            </p>
          </div>
        </>
      )}

      {(item.state === "USED" || item.state === "TOSSED") && (
        <div className="mt-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">
            Still have it?{" "}
            <button
              type="button"
              onClick={() => moveBackHome(item)}
              className="rounded text-sm text-gray-600 underline hover:text-gray-900"
            >
              Move back to At home
            </button>
          </p>
        </div>
      )}

      {item.state === "TO_BUY" && (
        <p className="mt-4 text-sm text-gray-500">
          This one is still on the <Link href="/list" className="underline">list</Link> — nothing to
          see yet.
        </p>
      )}

      {tossTarget && (
        <ConfirmDialog
          title={`Tossed before its date`}
          body={`It kept ${tossTarget.kept} day${tossTarget.kept === 1 ? "" : "s"} instead of the usual ${product.shelfLifeDays}. Use ${tossTarget.kept} day${tossTarget.kept === 1 ? "" : "s"} next time?`}
          confirmLabel={`Keep ${tossTarget.kept} day${tossTarget.kept === 1 ? "" : "s"}`}
          tone="primary"
          extraAction={{
            label: "Just toss",
            onClick: () => {
              const target = tossTarget;
              setTossTarget(null);
              endItem(target.item, "TOSSED");
            },
          }}
          pending={ending}
          onConfirm={() => {
            const target = tossTarget;
            setTossTarget(null);
            endItem(target.item, "TOSSED", true, target.kept);
          }}
          onCancel={() => setTossTarget(null)}
        />
      )}

      <ToastView toast={toast} onPause={pauseToast} onResume={resumeToast} />
    </div>
  );
}
