import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { Category, ItemState, UseBySource } from "../../generated/prisma/enums";
import { AppError } from "../shared/errors";
import { toNameKey } from "../shared/naming";
import { dateToYmd, type Ymd } from "../shared/dates";

export type ItemView = {
  id: number;
  note: string | null;
  state: ItemState;
  createdAt: Date;
  boughtOn: Ymd | null;
  useBy: Ymd | null;
  useBySource: UseBySource | null;
  resolvedOn: Ymd | null;
  product: { id: number; name: string; category: Category };
  store: { id: number; name: string } | null;
};

export const itemInclude = {
  product: { select: { id: true, name: true, category: true } },
  store: { select: { id: true, name: true } },
} as const;

export type ItemWithRelations = Prisma.ItemGetPayload<{ include: typeof itemInclude }>;

export function toItemView(item: ItemWithRelations): ItemView {
  return {
    id: item.id,
    note: item.note,
    state: item.state,
    createdAt: item.createdAt,
    boughtOn: item.boughtOn === null ? null : dateToYmd(item.boughtOn),
    useBy: item.useBy === null ? null : dateToYmd(item.useBy),
    useBySource: item.useBySource,
    resolvedOn: item.resolvedOn === null ? null : dateToYmd(item.resolvedOn),
    product: item.product,
    store: item.store,
  };
}

function isItemState(value: unknown): value is ItemState {
  return typeof value === "string" && value in ItemState;
}

function parseStoreFilter(raw: string | null): number | null {
  if (raw === null || raw === "") return null;
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(422, "VALIDATION", "Unknown store filter.");
  }
  return id;
}

export async function listItems(
  db: PrismaClient,
  filters: { state?: unknown; storeId?: unknown; search?: unknown; order?: unknown },
): Promise<ItemView[]> {
  let stateFilter: ItemState | undefined;
  const rawState = filters.state === undefined || filters.state === null || filters.state === ""
    ? ItemState.TO_BUY
    : filters.state;
  if (rawState === "ALL") {
    stateFilter = undefined;
  } else if (isItemState(rawState)) {
    stateFilter = rawState;
  } else {
    throw new AppError(422, "VALIDATION", "Unknown state filter.");
  }
  const storeId = parseStoreFilter(
    typeof filters.storeId === "string" ? filters.storeId : null,
  );
  const search =
    typeof filters.search === "string" && filters.search.trim() !== ""
      ? toNameKey(filters.search)
      : "";
  const descending = filters.order === "desc";

  const items = await db.item.findMany({
    where: {
      ...(stateFilter ? { state: stateFilter } : {}),
      ...(storeId !== null ? { OR: [{ storeId }, { storeId: null }] } : {}),
      ...(search ? { product: { nameKey: { contains: search } } } : {}),
    },
    orderBy: descending
      ? [{ createdAt: "desc" }, { id: "desc" }]
      : [{ createdAt: "asc" }, { id: "asc" }],
    include: itemInclude,
  });

  return items.map(toItemView);
}

export async function getItemView(db: PrismaClient, id: number): Promise<ItemView | null> {
  const item = await db.item.findUnique({ where: { id }, include: itemInclude });
  return item === null ? null : toItemView(item);
}
