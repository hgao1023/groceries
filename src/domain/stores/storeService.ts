import type { PrismaClient, Store } from "../../generated/prisma/client";
import { AppError } from "../shared/errors";
import { toNameKey } from "../shared/naming";
import { parseName, recordOf } from "../shared/validation";

const MAX_NAME_LENGTH = 100;

export async function requireStore(db: PrismaClient, id: number): Promise<Store> {
  const store = await db.store.findUnique({ where: { id } });
  if (!store) {
    throw new AppError(422, "VALIDATION", "Choose an existing store.");
  }
  return store;
}

export type StoreListItem = {
  id: number;
  name: string;
  productCount: number;
  itemCount: number;
};

async function assertNameAvailable(
  db: PrismaClient,
  nameKey: string,
  name: string,
  excludeId?: number,
): Promise<void> {
  const duplicate = await db.store.findFirst({
    where: { nameKey, ...(excludeId === undefined ? {} : { id: { not: excludeId } }) },
  });
  if (duplicate) {
    throw new AppError(409, "STORE_NAME_TAKEN", `A store called "${duplicate.name}" already exists.`);
  }
}

export async function listStores(db: PrismaClient): Promise<StoreListItem[]> {
  const stores = await db.store.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true, items: true } } },
  });
  return stores.map(({ id, name, _count }) => ({
    id,
    name,
    productCount: _count.products,
    itemCount: _count.items,
  }));
}

export async function getStore(db: PrismaClient, id: number): Promise<StoreListItem | null> {
  const store = await db.store.findUnique({
    where: { id },
    include: { _count: { select: { products: true, items: true } } },
  });
  if (store === null) return null;
  return {
    id: store.id,
    name: store.name,
    productCount: store._count.products,
    itemCount: store._count.items,
  };
}

export async function createStore(db: PrismaClient, body: unknown): Promise<Store> {
  const name = parseName(recordOf(body).name, "Store name", MAX_NAME_LENGTH);
  const nameKey = toNameKey(name);
  await assertNameAvailable(db, nameKey, name);
  return db.store.create({ data: { name, nameKey } });
}

export async function renameStore(db: PrismaClient, id: number, body: unknown): Promise<Store> {
  const name = parseName(recordOf(body).name, "Store name", MAX_NAME_LENGTH);
  const store = await db.store.findUnique({ where: { id } });
  if (!store) {
    throw new AppError(404, "NOT_FOUND", "Store not found.");
  }
  const nameKey = toNameKey(name);
  await assertNameAvailable(db, nameKey, name, id);
  return db.store.update({ where: { id }, data: { name, nameKey } });
}

export async function deleteStore(db: PrismaClient, id: number): Promise<void> {
  const store = await db.store.findUnique({ where: { id } });
  if (!store) {
    throw new AppError(404, "NOT_FOUND", "Store not found.");
  }
  await db.store.delete({ where: { id } });
}
