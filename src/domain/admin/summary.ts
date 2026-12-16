import type { PrismaClient } from "../../generated/prisma/client";

export type AdminSummary = {
  products: number;
  stores: number;
  items: number;
};

export async function getAdminSummary(db: PrismaClient): Promise<AdminSummary> {
  const [products, stores, items] = await Promise.all([
    db.product.count(),
    db.store.count(),
    db.item.count(),
  ]);
  return { products, stores, items };
}
