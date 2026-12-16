"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Product } from "@/lib/api";
import { CATEGORIES, categoryLabel } from "@/domain/products/categories";
import { LoadError, useAsyncData } from "@/components/PageState";
import { PageHeading } from "@/components/PageHeading";
import { ProductPicture } from "@/components/ProductPicture";
import { CategorySelect } from "@/components/CategorySelect";
import { ToastView, useToast } from "@/components/Toast";
import { AddWarningBanner, useAddToList } from "@/components/AddToList";

export default function BrowsePage() {
  const { toast, showToast, pauseToast, resumeToast } = useToast();
  const [categoryFilter, setCategoryFilter] = useState("");

  const { data, state, error, reload } = useAsyncData(async () => {
    const { products } = await api.products.list({
      category: categoryFilter || undefined,
    });
    return products;
  }, [categoryFilter]);

  const {
    add,
    adding,
    pendingConfirm,
    confirmOverride,
    cancelConfirm,
    error: addError,
  } = useAddToList({ notify: showToast, onSettled: reload });
  const warningRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pendingConfirm) {
      warningRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [pendingConfirm]);

  const groups = useMemo(() => {
    if (!data) return [];
    return CATEGORIES.map((category) => ({
      key: category,
      label: categoryLabel(category),
      products: data.filter((product) => product.category === category),
    })).filter((group) => group.products.length > 0);
  }, [data]);

  if (state === "loading") {
    return <p className="mt-6 text-sm text-gray-500">Loading products…</p>;
  }

  if (state === "error") {
    return <LoadError message={error ?? ""} onRetry={() => void reload()} />;
  }

  if (!data) return null;

  function tileText(product: Product): string {
    if (product.onList) return "On the list";
    if (product.atHomeCount > 0) {
      return product.atHomeCount === 1 ? "1 at home" : `${product.atHomeCount} at home`;
    }
    return "";
  }

  return (
    <div>
      <PageHeading
        title="Browse"
        line={`${data.length} ${data.length === 1 ? "product" : "products"} · Tap a product to add it to the list.`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <CategorySelect
          value={categoryFilter}
          onChange={setCategoryFilter}
          ariaLabel="Filter by category"
          emptyLabel="All categories"
        />
      </div>

      {addError && (
        <p className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {addError}
        </p>
      )}

      {pendingConfirm && (
        <div ref={warningRef} className="mt-4 rounded-lg border border-amber-200 bg-white p-3">
          <AddWarningBanner
            pendingConfirm={pendingConfirm}
            onConfirm={() => {
              if (!pendingConfirm) return;
              void confirmOverride(pendingConfirm.payload, pendingConfirm.productName);
            }}
            onCancel={cancelConfirm}
          />
        </div>
      )}

      <div className="mt-4 flex flex-col gap-6">
        {groups.map((group) => (
          <section key={group.key}>
            <h2 className="text-sm font-semibold text-gray-700">
              {group.label}
              <span className="ml-2 text-xs font-normal text-gray-400">
                {group.products.length}
              </span>
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {group.products.map((product) => {
                const sub = tileText(product);
                if (product.onList) {
                  return (
                    <div
                      key={product.id}
                      aria-label={`${product.name} — already on the list`}
                      className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-center opacity-60"
                    >
                      <ProductPicture product={product} size="lg" className="mx-auto" />
                      <p className="mt-2 text-sm font-medium text-gray-500">
                        {product.name}
                      </p>
                      {sub && <p className="text-xs text-gray-400">{sub}</p>}
                    </div>
                  );
                }
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={adding}
                    onClick={() => void add({ productId: product.id }, product.name)}
                    aria-label={`Add ${product.name} to the list`}
                    className="rounded-2xl border border-gray-200 bg-white p-4 text-center shadow-sm transition-colors hover:border-accent disabled:opacity-50"
                  >
                    <ProductPicture product={product} size="lg" className="mx-auto" />
                    <p className="mt-2 text-sm font-semibold">{product.name}</p>
                    {sub && <p className="text-xs text-gray-500">{sub}</p>}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {data.length === 0 && (
        <p className="mt-4 text-sm text-gray-500">
          No products in this category yet. Add some in Admin → Products.
        </p>
      )}

      <ToastView toast={toast} onPause={pauseToast} onResume={resumeToast} />
    </div>
  );
}
