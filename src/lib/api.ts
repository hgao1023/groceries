import { Category, ItemState, ShelfLifeSource, UseBySource } from "../generated/prisma/enums";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.body
      ? { "content-type": "application/json", ...init.headers }
      : init?.headers,
  });
  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => undefined);
    const err = (body as { error?: { code?: string; message?: string } } | undefined)?.error;
    throw new ApiError(res.status, err?.code ?? "UNKNOWN", err?.message ?? "Something went wrong.");
  }
  return res.json() as Promise<T>;
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong.";
}

export type Store = {
  id: number;
  name: string;
  productCount: number;
  itemCount: number;
};

export type AdminSummary = {
  products: number;
  stores: number;
  items: number;
};

export type Product = {
  id: number;
  name: string;
  category: Category;
  shelfLifeDays: number | null;
  nonPerishable: boolean;
  shelfLifeSource: ShelfLifeSource;
  usualStore: { id: number; name: string } | null;
  onList: boolean;
  atHomeCount: number;
  boughtCount: number;
  tossedCount: number;
};

export type ProductInput = {
  name: string;
  category: Category;
  shelfLifeDays: number | null;
  nonPerishable: boolean;
  usualStoreId: number | null;
};

export type ItemView = {
  id: number;
  note: string | null;
  state: ItemState;
  createdAt: string;
  boughtOn: string | null;
  useBy: string | null;
  useBySource: UseBySource | null;
  resolvedOn: string | null;
  product: { id: number; name: string; category: Category };
  store: { id: number; name: string } | null;
};

export type AtHomeWarning = {
  atHomeCount: number;
  daysLeft: number | null;
  message: string;
};

export type AddItemInput = {
  productId?: number;
  product?: ProductInput;
  note?: string;
  storeId?: number | null;
  confirm?: boolean;
  today?: string;
};

export type PatchItemResult = {
  item: ItemView;
  useBy?: string | null;
  estimated?: boolean;
  newItem?: ItemView | null;
  alreadyOnList?: boolean;
};

export const api = {
  admin: {
    summary: () => request<{ summary: AdminSummary }>("/api/admin/summary"),
  },
  items: {
    list: (params?: {
      state?: ItemState | "ALL";
      storeId?: number;
      search?: string;
      order?: "asc" | "desc";
    }) => {
      const query = new URLSearchParams();
      if (params?.state) query.set("state", params.state);
      if (params?.storeId) query.set("storeId", String(params.storeId));
      if (params?.search) query.set("search", params.search);
      if (params?.order) query.set("order", params.order);
      const suffix = query.toString();
      return request<{ items: ItemView[] }>(`/api/items${suffix ? `?${suffix}` : ""}`);
    },
    add: async (
      input: AddItemInput,
    ): Promise<{ created: true; item: ItemView } | { created: false; warning: AtHomeWarning }> => {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const body = (await res.json()) as { item: ItemView };
        return { created: true, item: body.item };
      }
      const body: unknown = await res.json().catch(() => undefined);
      const record = body as {
        warning?: AtHomeWarning;
        error?: { code?: string; message?: string };
      };
      if (record?.warning) return { created: false, warning: record.warning };
      throw new ApiError(
        res.status,
        record?.error?.code ?? "UNKNOWN",
        record?.error?.message ?? "Something went wrong.",
      );
    },
    update: (
      id: number,
      input: {
        note?: string;
        storeId?: number | null;
        boughtOn?: string;
        useBy?: string;
        today?: string;
      },
    ) =>
      request<PatchItemResult>(`/api/items/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    get: (id: number) => request<{ item: ItemView }>(`/api/items/${id}`),
    tick: (id: number, today: string) =>
      request<PatchItemResult>(`/api/items/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ tickToday: today }),
      }),
    untick: (id: number) =>
      request<PatchItemResult>(`/api/items/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ untick: true }),
      }),
    reopen: (id: number) =>
      request<PatchItemResult>(`/api/items/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ reopen: true }),
      }),
    setDate: (id: number, useBy: string) =>
      request<PatchItemResult>(`/api/items/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ useBy }),
      }),
    end: (
      id: number,
      input: {
        end: "USED" | "TOSSED";
        today: string;
        buyAgain?: boolean;
        adjustShelfLife?: boolean;
      },
    ) =>
      request<PatchItemResult>(`/api/items/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    remove: (id: number) => request<void>(`/api/items/${id}`, { method: "DELETE" }),
    deleteRecord: (id: number) =>
      request<void>(`/api/items/${id}?scope=record`, { method: "DELETE" }),
  },
  products: {
    list: (params?: { search?: string; category?: string; usualStoreId?: string }) => {
      const query = new URLSearchParams();
      if (params?.search) query.set("search", params.search);
      if (params?.category) query.set("category", params.category);
      if (params?.usualStoreId) query.set("usualStoreId", params.usualStoreId);
      const suffix = query.toString();
      return request<{ products: Product[] }>(`/api/products${suffix ? `?${suffix}` : ""}`);
    },
    get: (id: number) => request<{ product: Product }>(`/api/products/${id}`),
    create: (input: ProductInput) =>
      request<{ product: Product }>("/api/products", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    update: (id: number, input: ProductInput) =>
      request<{ product: Product }>(`/api/products/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    remove: (id: number) => request<void>(`/api/products/${id}`, { method: "DELETE" }),
  },
  stores: {
    list: () => request<{ stores: Store[] }>("/api/stores"),
    get: (id: number) => request<{ store: Store }>(`/api/stores/${id}`),
    create: (name: string) =>
      request<{ store: Store }>("/api/stores", { method: "POST", body: JSON.stringify({ name }) }),
    rename: (id: number, name: string) =>
      request<{ store: Store }>(`/api/stores/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      }),
    remove: (id: number) => request<void>(`/api/stores/${id}`, { method: "DELETE" }),
  },
};
