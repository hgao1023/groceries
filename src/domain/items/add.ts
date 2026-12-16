import type { Item, PrismaClient, Product } from "../../generated/prisma/client";
import { Prisma } from "../../generated/prisma/client";
import { ItemState, ShelfLifeSource } from "../../generated/prisma/enums";
import { AppError } from "../shared/errors";
import { toNameKey } from "../shared/naming";
import { parseProductInput } from "../products/validation";
import { requireStore } from "../stores/storeService";
import { atHomeWarning, type AtHomeWarning } from "./warnings";
import { parseNote, parseStoreId } from "./fields";
import { parseYmd, todayYmd, ymdToDate } from "../shared/dates";
import { recordOf } from "../shared/validation";

export type AddListItemResult =
  | { created: true; item: Item }
  | { created: false; warning: AtHomeWarning };

export async function addListItem(db: PrismaClient, body: unknown): Promise<AddListItemResult> {
  const record = recordOf(body);

  const hasProductId = record.productId !== undefined && record.productId !== null;
  const hasProduct = record.product !== undefined && record.product !== null;
  if (hasProductId === hasProduct) {
    throw new AppError(422, "VALIDATION", "Send either an existing product id or a new product.");
  }

  const note = parseNote(record.note);
  const storeId = parseStoreId(record.storeId);
  const confirm = record.confirm === true;

  let product: Product | null = null;
  let newProduct: ReturnType<typeof parseProductInput> | null = null;

  if (hasProductId) {
    const productId =
      typeof record.productId === "number" ? record.productId : Number(record.productId);
    if (!Number.isInteger(productId) || productId < 1) {
      throw new AppError(422, "VALIDATION", "Choose a product.");
    }
    product = await db.product.findUnique({ where: { id: productId } });
    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found.");
    }
  } else {
    const input = parseProductInput(record.product);
    const existing = await db.product.findFirst({ where: { nameKey: toNameKey(input.name) } });
    if (existing) {
      product = existing;
    } else {
      newProduct = input;
    }
  }

  let resolvedStoreId: number | null;
  if (storeId === undefined) {
    resolvedStoreId = product ? product.usualStoreId : newProduct!.usualStoreId;
  } else {
    resolvedStoreId = storeId;
    if (storeId !== null) await requireStore(db, storeId);
  }

  const displayName = product ? product.name : newProduct!.name;

  if (product) {
    const onList = await db.item.findFirst({
      where: { productId: product.id, state: ItemState.TO_BUY },
    });
    if (onList) {
      throw new AppError(
        409,
        "ALREADY_ON_LIST",
        `${product.name} is already on the list — edit its note there instead.`,
      );
    }
    const warning = await atHomeWarning(
      db,
      product.id,
      product.name,
      ymdToDate(record.today === undefined || record.today === null || record.today === ""
        ? todayYmd()
        : parseYmd(record.today, "Today's date")),
    );
    if (warning && !confirm) {
      return { created: false, warning };
    }
  }

  try {
    const item = await db.$transaction(async (tx) => {
      let productId: number;
      if (product) {
        productId = product.id;
      } else {
        const created = await tx.product.create({
          data: {
            ...newProduct!,
            nameKey: toNameKey(newProduct!.name),
            shelfLifeSource: ShelfLifeSource.TYPICAL,
          },
        });
        productId = created.id;
      }
      return tx.item.create({
        data: { productId, storeId: resolvedStoreId, note, state: ItemState.TO_BUY },
        include: {
          product: { select: { id: true, name: true, category: true } },
          store: { select: { id: true, name: true } },
        },
      });
    });
    return { created: true, item };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError(
        409,
        "ALREADY_ON_LIST",
        `${displayName} is already on the list — edit its note there instead.`,
      );
    }
    throw error;
  }
}
