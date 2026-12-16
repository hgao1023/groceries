import { Category } from "../../generated/prisma/enums";
import { AppError } from "../shared/errors";
import { parseName, recordOf } from "../shared/validation";
import { isCategory } from "./categories";

const MAX_NAME_LENGTH = 100;
const MIN_SHELF_LIFE = 1;
const MAX_SHELF_LIFE = 999;

export type ProductInput = {
  name: string;
  category: Category;
  shelfLifeDays: number | null;
  nonPerishable: boolean;
  usualStoreId: number | null;
};

export function parseProductInput(body: unknown): ProductInput {
  const record = recordOf(body);

  const typed = parseName(record.name, "Product name", MAX_NAME_LENGTH);
  const name = typed.charAt(0).toUpperCase() + typed.slice(1);

  if (!isCategory(record.category)) {
    throw new AppError(422, "VALIDATION", "Choose a category.");
  }
  const category = record.category;

  const nonPerishable =
    record.nonPerishable === undefined ? false : record.nonPerishable;
  if (typeof nonPerishable !== "boolean") {
    throw new AppError(422, "VALIDATION", "Mark whether the product doesn't go bad.");
  }

  const shelfLifeDays = parseShelfLifeDays(record.shelfLifeDays, nonPerishable);
  const usualStoreId = parseUsualStoreId(record.usualStoreId);

  return { name, category, shelfLifeDays, nonPerishable, usualStoreId };
}

function parseShelfLifeDays(raw: unknown, nonPerishable: boolean): number | null {
  if (nonPerishable) {
    if (raw === undefined || raw === null || raw === "") return null;
    throw new AppError(422, "VALIDATION", "A product that doesn't go bad has no shelf life.");
  }
  const days =
    typeof raw === "number"
      ? raw
      : typeof raw === "string" && raw.trim() !== ""
        ? Number(raw)
        : NaN;
  if (!Number.isInteger(days) || days < MIN_SHELF_LIFE || days > MAX_SHELF_LIFE) {
    throw new AppError(
      422,
      "VALIDATION",
      `Enter a shelf life between ${MIN_SHELF_LIFE} and ${MAX_SHELF_LIFE} days, or mark it as doesn't go bad.`,
    );
  }
  return days;
}

function parseUsualStoreId(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const id = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(422, "VALIDATION", "The usual store is invalid.");
  }
  return id;
}
