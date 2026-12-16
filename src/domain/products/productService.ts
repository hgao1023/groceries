import type { PrismaClient, Product } from "../../generated/prisma/client";
import { ItemState, ShelfLifeSource } from "../../generated/prisma/enums";
import { AppError } from "../shared/errors";
import { toNameKey } from "../shared/naming";
import { requireStore } from "../stores/storeService";
import { isCategory } from "./categories";
import { parseProductInput, type ProductInput } from "./validation";

export type ProductListItem = {
  id: number;
  name: string;
  category: ProductInput["category"];
  shelfLifeDays: number | null;
  nonPerishable: boolean;
  shelfLifeSource: ShelfLifeSource;
  usualStore: { id: number; name: string } | null;
  onList: boolean;
  atHomeCount: number;
  boughtCount: number;
  tossedCount: number;
};

export async function listProducts(
  db: PrismaClient,
  filters: { search?: unknown; category?: unknown; usualStoreId?: unknown },
): Promise<ProductListItem[]> {
  const search =
    typeof filters.search === "string" && filters.search.trim() !== "" ? toNameKey(filters.search) : "";
  if (
    filters.category !== undefined &&
    filters.category !== null &&
    filters.category !== "" &&
    !isCategory(filters.category)
  ) {
    throw new AppError(422, "VALIDATION", "Unknown category filter.");
  }
  const category = isCategory(filters.category) ? filters.category : undefined;

  let usualStoreId: number | null | undefined;
  if (typeof filters.usualStoreId === "string" && filters.usualStoreId !== "") {
    if (filters.usualStoreId === "none") {
      usualStoreId = null;
    } else {
      const parsed = Number(filters.usualStoreId);
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new AppError(422, "VALIDATION", "Unknown usual store filter.");
      }
      usualStoreId = parsed;
    }
  }

  const [products, bought, tossed, onList, atHome] = await Promise.all([
    db.product.findMany({
      where: {
        ...(search ? { nameKey: { contains: search } } : {}),
        ...(category ? { category } : {}),
        ...(usualStoreId === undefined ? {} : { usualStoreId }),
      },
      orderBy: { name: "asc" },
      include: { usualStore: true },
    }),
    db.item.groupBy({
      by: ["productId"],
      _count: true,
      where: { state: { not: ItemState.TO_BUY } },
    }),
    db.item.groupBy({
      by: ["productId"],
      _count: true,
      where: { state: ItemState.TOSSED },
    }),
    db.item.groupBy({
      by: ["productId"],
      _count: true,
      where: { state: ItemState.TO_BUY },
    }),
    db.item.groupBy({
      by: ["productId"],
      _count: true,
      where: { state: ItemState.AT_HOME },
    }),
  ]);

  const boughtCounts = new Map(bought.map((row) => [row.productId, row._count]));
  const tossedCounts = new Map(tossed.map((row) => [row.productId, row._count]));
  const onListIds = new Set(onList.map((row) => row.productId));
  const atHomeCounts = new Map(atHome.map((row) => [row.productId, row._count]));

  return products.map((product) => ({
    id: product.id,
    name: product.name,
    category: product.category,
    shelfLifeDays: product.shelfLifeDays,
    nonPerishable: product.nonPerishable,
    shelfLifeSource: product.shelfLifeSource,
    usualStore: product.usualStore ? { id: product.usualStore.id, name: product.usualStore.name } : null,
    onList: onListIds.has(product.id),
    atHomeCount: atHomeCounts.get(product.id) ?? 0,
    boughtCount: boughtCounts.get(product.id) ?? 0,
    tossedCount: tossedCounts.get(product.id) ?? 0,
  }));
}

export async function getProduct(db: PrismaClient, id: number): Promise<Product | null> {
  return db.product.findUnique({ where: { id }, include: { usualStore: true } });
}

async function assertNameAvailable(
  db: PrismaClient,
  nameKey: string,
  name: string,
  excludeId?: number,
): Promise<void> {
  const duplicate = await db.product.findFirst({
    where: { nameKey, ...(excludeId === undefined ? {} : { id: { not: excludeId } }) },
  });
  if (duplicate) {
    throw new AppError(409, "PRODUCT_NAME_TAKEN", `A product called "${duplicate.name}" already exists.`);
  }
}

export async function createProduct(db: PrismaClient, body: unknown): Promise<Product> {
  const input = parseProductInput(body);
  if (input.usualStoreId !== null) await requireStore(db, input.usualStoreId);
  const nameKey = toNameKey(input.name);
  await assertNameAvailable(db, nameKey, input.name);
  return db.product.create({
    data: { ...input, nameKey, shelfLifeSource: ShelfLifeSource.TYPICAL },
  });
}

export async function updateProduct(db: PrismaClient, id: number, body: unknown): Promise<Product> {
  const input = parseProductInput(body);
  const current = await db.product.findUnique({ where: { id } });
  if (!current) {
    throw new AppError(404, "NOT_FOUND", "Product not found.");
  }
  if (input.usualStoreId !== null) await requireStore(db, input.usualStoreId);
  const nameKey = toNameKey(input.name);
  await assertNameAvailable(db, nameKey, input.name, id);

  const shelfLifeChanged =
    current.shelfLifeDays !== input.shelfLifeDays ||
    current.nonPerishable !== input.nonPerishable;

  return db.product.update({
    where: { id },
    data: {
      name: input.name,
      category: input.category,
      shelfLifeDays: input.shelfLifeDays,
      nonPerishable: input.nonPerishable,
      usualStoreId: input.usualStoreId,
      nameKey,
      shelfLifeSource: shelfLifeChanged ? ShelfLifeSource.ADJUSTED : current.shelfLifeSource,
    },
  });
}

export async function deleteProduct(db: PrismaClient, id: number): Promise<void> {
  const product = await db.product.findUnique({
    where: { id },
    include: { _count: { select: { items: true } } },
  });
  if (!product) {
    throw new AppError(404, "NOT_FOUND", "Product not found.");
  }
  if (product._count.items > 0) {
    const count = product._count.items;
    throw new AppError(
      409,
      "PRODUCT_HAS_ITEMS",
      `"${product.name}" can't be deleted because it has ${count === 1 ? "an item" : `${count} items`}. Fix or remove them in the Items section instead.`,
    );
  }
  await db.product.delete({ where: { id } });
}
