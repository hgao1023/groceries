import { Prisma } from "../../generated/prisma/client";
import type { Item, PrismaClient } from "../../generated/prisma/client";
import { ItemState, ShelfLifeSource, UseBySource } from "../../generated/prisma/enums";
import { AppError } from "../shared/errors";
import { addDaysYmd, dateToYmd, daysBetweenYmd, parseYmd, ymdToDate, type Ymd } from "../shared/dates";
import { itemInclude, toItemView, type ItemView, type ItemWithRelations } from "./queries";
import { recordOf } from "../shared/validation";

type Db = Prisma.TransactionClient;

const STATE_LABEL: Record<ItemState, string> = {
  [ItemState.TO_BUY]: "items on the list",
  [ItemState.AT_HOME]: "items at home",
  [ItemState.USED]: "used up items",
  [ItemState.TOSSED]: "tossed items",
};

type TransitionData = {
  boughtOn?: Date | null;
  useBy?: Date | null;
  useBySource?: UseBySource | null;
  resolvedOn?: Date | null;
};

async function alreadyOnListError(db: Db, productId: number): Promise<AppError> {
  const product = await db.product.findUnique({ where: { id: productId } });
  return new AppError(
    409,
    "ALREADY_ON_LIST",
    `${product?.name ?? "This product"} is already on the list — edit its note there instead.`,
  );
}

async function transitionItem(
  db: Db,
  id: number,
  from: ItemState[],
  to: ItemState,
  data: TransitionData,
  verb: string,
): Promise<ItemWithRelations> {
  let updated: ItemWithRelations;
  try {
    const result = await db.item.updateMany({
      where: { id, state: { in: from } },
      data: { state: to, ...data },
    });
    if (result.count === 0) {
      const item = await db.item.findUnique({ where: { id } });
      if (!item) {
        throw new AppError(404, "NOT_FOUND", "Item not found.");
      }
      throw new AppError(
        409,
        "INVALID_STATE",
        `Only ${from.map((state) => STATE_LABEL[state]).join(" or ")} can be ${verb}.`,
      );
    }
    updated = await db.item.findUniqueOrThrow({ where: { id }, include: itemInclude });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const item = await db.item.findUnique({ where: { id } });
      if (item) throw await alreadyOnListError(db, item.productId);
    }
    throw error;
  }
  return updated;
}

export type TickOutcome = { item: ItemView; useBy: Ymd | null; estimated: boolean };
export type EndOutcome = { item: ItemView; newItem: ItemView | null; alreadyOnList: boolean };

export async function tickItem(db: PrismaClient, id: number, body: unknown): Promise<TickOutcome> {
  const today = parseYmd(recordOf(body).tickToday, "Today's date");
  const current = await db.item.findUnique({ where: { id } });
  if (!current) {
    throw new AppError(404, "NOT_FOUND", "Item not found.");
  }
  const product = await db.product.findUniqueOrThrow({ where: { id: current.productId } });
  const useBy =
    !product.nonPerishable && product.shelfLifeDays !== null
      ? addDaysYmd(today, product.shelfLifeDays)
      : null;
  const item = await transitionItem(
    db,
    id,
    [ItemState.TO_BUY],
    ItemState.AT_HOME,
    {
      boughtOn: ymdToDate(today),
      useBy: useBy === null ? null : ymdToDate(useBy),
      useBySource: useBy === null ? null : UseBySource.ESTIMATE,
      resolvedOn: null,
    },
    "ticked off",
  );
  return { item: toItemView(item), useBy, estimated: useBy !== null };
}

export async function untickItem(db: PrismaClient, id: number): Promise<ItemView> {
  const item = await transitionItem(
    db,
    id,
    [ItemState.AT_HOME],
    ItemState.TO_BUY,
    { boughtOn: null, useBy: null, useBySource: null, resolvedOn: null },
    "put back on the list",
  );
  return toItemView(item);
}

export async function reopenItem(db: PrismaClient, id: number): Promise<ItemView> {
  const item = await transitionItem(
    db,
    id,
    [ItemState.USED, ItemState.TOSSED],
    ItemState.AT_HOME,
    { resolvedOn: null },
    "moved back to At home",
  );
  return toItemView(item);
}

async function shortenShelfLife(db: Db, item: Item, today: Ymd): Promise<void> {
  const product = await db.product.findUnique({ where: { id: item.productId } });
  if (!product || product.nonPerishable || item.boughtOn === null) return;
  const kept = daysBetweenYmd(dateToYmd(item.boughtOn), today);
  if (kept < 1 || product.shelfLifeDays === null || kept >= product.shelfLifeDays) return;
  await db.product.update({
    where: { id: product.id },
    data: { shelfLifeDays: kept, shelfLifeSource: ShelfLifeSource.ADJUSTED },
  });
}

export async function endItem(db: PrismaClient, id: number, body: unknown): Promise<EndOutcome> {
  const record = recordOf(body);
  const end = record.end;
  if (end !== ItemState.USED && end !== ItemState.TOSSED) {
    throw new AppError(422, "VALIDATION", "End must be used or tossed.");
  }
  const today = parseYmd(record.today, "Today's date");
  const buyAgain = record.buyAgain === true;
  const adjustShelfLife = record.adjustShelfLife === true;
  const verb = end === ItemState.USED ? "marked used up" : "tossed";

  const current = await db.item.findUnique({ where: { id } });
  if (!current) {
    throw new AppError(404, "NOT_FOUND", "Item not found.");
  }

  return db.$transaction(async (tx) => {
    const ended = await transitionItem(
      tx,
      id,
      [ItemState.AT_HOME],
      end,
      { resolvedOn: ymdToDate(today) },
      verb,
    );
    if (adjustShelfLife) await shortenShelfLife(tx, ended, today);
    let newItem: ItemWithRelations | null = null;
    let alreadyOnList = false;
    if (buyAgain) {
      const existing = await tx.item.findFirst({
        where: { productId: ended.productId, state: ItemState.TO_BUY },
      });
      if (existing) {
        alreadyOnList = true;
      } else {
        try {
          newItem = await tx.item.create({
            data: { productId: ended.productId, storeId: ended.storeId, state: ItemState.TO_BUY },
            include: itemInclude,
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            alreadyOnList = true;
          } else {
            throw error;
          }
        }
      }
    }
    return {
      item: toItemView(ended),
      newItem: newItem === null ? null : toItemView(newItem),
      alreadyOnList,
    };
  });
}
