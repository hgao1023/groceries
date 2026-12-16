import "dotenv/config";
import { ItemState, Category, UseBySource } from "../generated/prisma/enums";
import { prisma } from "../lib/prisma";
import { toNameKey } from "../domain/shared/naming";

const stores = ["Trader Joe's", "Costco", "99 Ranch", "Walmart"];

const products: Array<{
  name: string;
  category: Category;
  store?: string;
  shelfLifeDays?: number;
  nonPerishable?: boolean;
}> = [
  { name: "Chicken", category: Category.MEAT_AND_FISH, store: "Costco", shelfLifeDays: 1 },
  { name: "Duck", category: Category.MEAT_AND_FISH, store: "99 Ranch", shelfLifeDays: 1 },
  { name: "Beef", category: Category.MEAT_AND_FISH, store: "Costco", shelfLifeDays: 3 },
  { name: "Pork", category: Category.MEAT_AND_FISH, store: "99 Ranch", shelfLifeDays: 3 },
  { name: "Salmon", category: Category.MEAT_AND_FISH, store: "Costco", shelfLifeDays: 1 },
  { name: "Shrimp", category: Category.MEAT_AND_FISH, store: "99 Ranch", shelfLifeDays: 1 },
  { name: "Eggs", category: Category.EGGS_AND_DAIRY, store: "Costco", shelfLifeDays: 21 },
  { name: "Milk", category: Category.EGGS_AND_DAIRY, store: "Trader Joe's", shelfLifeDays: 7 },
  { name: "Yogurt", category: Category.EGGS_AND_DAIRY, store: "Walmart", shelfLifeDays: 7 },
  { name: "Cheese", category: Category.EGGS_AND_DAIRY, store: "Costco", shelfLifeDays: 21 },
  { name: "Spinach", category: Category.VEGETABLES, store: "Trader Joe's", shelfLifeDays: 3 },
  { name: "Tomatoes", category: Category.VEGETABLES, store: "Trader Joe's", shelfLifeDays: 7 },
  { name: "Broccoli", category: Category.VEGETABLES, store: "Trader Joe's", shelfLifeDays: 3 },
  { name: "Mushrooms", category: Category.VEGETABLES, store: "99 Ranch", shelfLifeDays: 3 },
  { name: "Carrots", category: Category.VEGETABLES, store: "99 Ranch", shelfLifeDays: 14 },
  { name: "Apples", category: Category.FRUIT, store: "Costco", shelfLifeDays: 28 },
  { name: "Bananas", category: Category.FRUIT, store: "Walmart", shelfLifeDays: 3 },
  { name: "Strawberries", category: Category.FRUIT, store: "Costco", shelfLifeDays: 2 },
  { name: "Rice", category: Category.PANTRY, store: "Walmart", nonPerishable: true },
  { name: "Bread", category: Category.PANTRY, store: "Trader Joe's", shelfLifeDays: 3 },
];

const listItems: Array<{ product: string; store?: string | null; note?: string }> = [
  { product: "Chicken", note: "2 lb" },
  { product: "Duck", note: "whole" },
  { product: "Beef", note: "1 lb" },
  { product: "Pork" },
  { product: "Salmon", note: "1 lb fillet" },
  { product: "Shrimp" },
  { product: "Eggs", note: "2 dozen" },
  { product: "Milk" },
  { product: "Yogurt", store: null, note: "any store" },
  { product: "Spinach" },
  { product: "Tomatoes", note: "on the vine" },
  { product: "Broccoli" },
  { product: "Bananas" },
  { product: "Strawberries", note: "2 packs" },
  { product: "Apples", note: "Honeycrisp" },
];

const atHomeItems: Array<{
  product: string;
  boughtDaysAgo: number;
  note?: string;
  packageUseByInDays?: number;
}> = [
  { product: "Milk", boughtDaysAgo: 2, note: "1 gallon" },
  { product: "Chicken", boughtDaysAgo: 3, note: "1.5 lb" },
  { product: "Salmon", boughtDaysAgo: 2, note: "1 lb" },
  { product: "Spinach", boughtDaysAgo: 3, note: "1 box" },
  { product: "Strawberries", boughtDaysAgo: 2 },
  { product: "Mushrooms", boughtDaysAgo: 1, note: "8 oz" },
  { product: "Bread", boughtDaysAgo: 2 },
  { product: "Cheese", boughtDaysAgo: 10, note: "unopened", packageUseByInDays: 15 },
  { product: "Carrots", boughtDaysAgo: 5, note: "2 lb" },
  { product: "Rice", boughtDaysAgo: 30, note: "5 lb bag" },
];

const historyItems: Array<{
  product: string;
  state: ItemState;
  boughtDaysAgo: number;
  resolvedDaysAgo: number;
}> = [
  { product: "Eggs", state: ItemState.USED, boughtDaysAgo: 25, resolvedDaysAgo: 10 },
  { product: "Beef", state: ItemState.USED, boughtDaysAgo: 12, resolvedDaysAgo: 10 },
  { product: "Yogurt", state: ItemState.USED, boughtDaysAgo: 20, resolvedDaysAgo: 14 },
  { product: "Bananas", state: ItemState.TOSSED, boughtDaysAgo: 6, resolvedDaysAgo: 5 },
  { product: "Spinach", state: ItemState.TOSSED, boughtDaysAgo: 15, resolvedDaysAgo: 12 },
  { product: "Bread", state: ItemState.TOSSED, boughtDaysAgo: 30, resolvedDaysAgo: 26 },
];

function dayOffset(days: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + days));
}

async function main(): Promise<void> {
  const [storeCount, productCount, itemCount] = await Promise.all([
    prisma.store.count(),
    prisma.product.count(),
    prisma.item.count(),
  ]);

  if (storeCount > 0 || productCount > 0 || itemCount > 0) {
    console.log("Database is not empty, skipping seed.");
    return;
  }

  await prisma.$transaction(async (tx) => {
    const storeIds = new Map<string, number>();
    for (const name of stores) {
      const store = await tx.store.create({
        data: { name, nameKey: toNameKey(name) },
      });
      storeIds.set(name, store.id);
    }

    const productData = new Map<string, (typeof products)[number]>();
    const productIds = new Map<string, number>();
    for (const product of products) {
      const created = await tx.product.create({
        data: {
          name: product.name,
          nameKey: toNameKey(product.name),
          category: product.category,
          shelfLifeDays: product.shelfLifeDays,
          nonPerishable: product.nonPerishable ?? false,
          usualStoreId: product.store ? storeIds.get(product.store) : undefined,
        },
      });
      productData.set(product.name, product);
      productIds.set(product.name, created.id);
    }

    for (const item of listItems) {
      const product = productData.get(item.product)!;
      await tx.item.create({
        data: {
          productId: productIds.get(item.product)!,
          storeId: item.store === null ? null : item.store ? storeIds.get(item.store) : product.store ? storeIds.get(product.store) : null,
          state: ItemState.TO_BUY,
          note: item.note,
        },
      });
    }

    for (const item of atHomeItems) {
      const product = productData.get(item.product)!;
      const boughtOn = dayOffset(-item.boughtDaysAgo);
      const useBy = product.nonPerishable
        ? null
        : item.packageUseByInDays !== undefined
          ? { date: dayOffset(item.packageUseByInDays), source: UseBySource.PACKAGE }
          : { date: dayOffset((product.shelfLifeDays ?? 0) - item.boughtDaysAgo), source: UseBySource.ESTIMATE };
      await tx.item.create({
        data: {
          productId: productIds.get(item.product)!,
          storeId: product.store ? storeIds.get(product.store) : null,
          state: ItemState.AT_HOME,
          note: item.note,
          boughtOn,
          useBy: useBy?.date,
          useBySource: useBy?.source,
        },
      });
    }

    for (const item of historyItems) {
      const product = productData.get(item.product)!;
      await tx.item.create({
        data: {
          productId: productIds.get(item.product)!,
          storeId: product.store ? storeIds.get(product.store) : null,
          state: item.state,
          boughtOn: dayOffset(-item.boughtDaysAgo),
          useBy: dayOffset((product.shelfLifeDays ?? 0) - item.boughtDaysAgo),
          useBySource: UseBySource.ESTIMATE,
          resolvedOn: dayOffset(-item.resolvedDaysAgo),
        },
      });
    }
  });

  console.log("Seeded 4 stores, 20 products, 31 items.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
