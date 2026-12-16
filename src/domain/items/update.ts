import type { PrismaClient } from "../../generated/prisma/client";
import { ItemState, UseBySource } from "../../generated/prisma/enums";
import { AppError } from "../shared/errors";
import { parseNote, parseStoreId } from "./fields";
import { requireStore } from "../stores/storeService";
import { itemInclude, toItemView, type ItemView } from "./queries";
import { dateToYmd, formatYmd, parseYmd, todayYmd, ymdToDate } from "../shared/dates";
import { recordOf } from "../shared/validation";
import { endItem, reopenItem, tickItem, untickItem, type EndOutcome } from "./transitions";

export type PatchResult = {
  item: ItemView;
  useBy?: string | null;
  estimated?: boolean;
  newItem?: ItemView | null;
  alreadyOnList?: boolean;
};

export async function editRecord(db: PrismaClient, id: number, body: unknown): Promise<PatchResult> {
  const record = recordOf(body);
  const hasNote = record.note !== undefined;
  const hasStore = record.storeId !== undefined;
  const hasBoughtOn = record.boughtOn !== undefined;
  const hasUseBy = record.useBy !== undefined;
  if (!hasNote && !hasStore && !hasBoughtOn && !hasUseBy) {
    throw new AppError(422, "VALIDATION", "Nothing to change.");
  }

  const item = await db.item.findUnique({ where: { id } });
  if (!item) {
    throw new AppError(404, "NOT_FOUND", "Item not found.");
  }
  if ((hasBoughtOn || hasUseBy) && item.state === ItemState.TO_BUY) {
    throw new AppError(422, "VALIDATION", "Only bought items have dates.");
  }

  const data: {
    note?: string | null;
    storeId?: number | null;
    boughtOn?: Date;
    useBy?: Date;
  } = {};
  if (hasNote) data.note = parseNote(record.note);
  if (hasStore) {
    const storeId = parseStoreId(record.storeId);
    data.storeId = storeId === undefined ? null : storeId;
    if (storeId !== undefined && storeId !== null) await requireStore(db, storeId);
  }

  const today =
    record.today === undefined || record.today === null || record.today === ""
      ? todayYmd()
      : parseYmd(record.today, "Today's date");
  const boughtOn = hasBoughtOn
    ? parseYmd(record.boughtOn, "Bought-on date")
    : item.boughtOn === null
      ? null
      : dateToYmd(item.boughtOn);
  const useBy = hasUseBy
    ? parseYmd(record.useBy, "Use-by date")
    : item.useBy === null
      ? null
      : dateToYmd(item.useBy);
  if (hasBoughtOn && boughtOn !== null && boughtOn > today) {
    throw new AppError(
      422,
      "VALIDATION",
      `The bought-on date can't be in the future (${formatYmd(boughtOn)}).`,
    );
  }
  if (boughtOn !== null && useBy !== null && useBy < boughtOn) {
    if (hasUseBy) {
      throw new AppError(
        422,
        "VALIDATION",
        `The use-by date can't be before the day you bought it (${formatYmd(boughtOn)}).`,
      );
    }
    throw new AppError(
      422,
      "VALIDATION",
      `The bought-on date can't be after the use-by date (${formatYmd(useBy)}).`,
    );
  }
  if (hasBoughtOn && boughtOn !== null) data.boughtOn = ymdToDate(boughtOn);
  if (hasUseBy && useBy !== null) data.useBy = ymdToDate(useBy);

  const useByChanged = useBy !== (item.useBy === null ? null : dateToYmd(item.useBy));
  const updated = await db.item.update({
    where: { id },
    data: {
      ...data,
      ...(useByChanged ? { useBySource: UseBySource.PACKAGE } : {}),
    },
    include: itemInclude,
  });
  return { item: toItemView(updated) };
}

export async function removeListItem(db: PrismaClient, id: number): Promise<void> {
  const result = await db.item.deleteMany({ where: { id, state: ItemState.TO_BUY } });
  if (result.count === 0) {
    const item = await db.item.findUnique({ where: { id } });
    if (!item) {
      throw new AppError(404, "NOT_FOUND", "Item not found.");
    }
    throw new AppError(
      409,
      "ITEM_NOT_ON_LIST",
      "Only items on the list can be removed. Mark at-home items as used or tossed instead.",
    );
  }
}

export async function deleteRecord(db: PrismaClient, id: number): Promise<void> {
  const item = await db.item.findUnique({ where: { id } });
  if (!item) {
    throw new AppError(404, "NOT_FOUND", "Item not found.");
  }
  await db.item.delete({ where: { id } });
}

export async function patchListItem(
  db: PrismaClient,
  id: number,
  body: unknown,
): Promise<PatchResult> {
  const record = recordOf(body);
  if (record.tickToday !== undefined) return tickItem(db, id, body);
  if (record.untick === true) return { item: await untickItem(db, id) };
  if (record.reopen === true) return { item: await reopenItem(db, id) };
  if (record.end !== undefined) {
    const outcome: EndOutcome = await endItem(db, id, body);
    return {
      item: outcome.item,
      newItem: outcome.newItem,
      alreadyOnList: outcome.alreadyOnList,
    };
  }
  return editRecord(db, id, body);
}
