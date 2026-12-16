import { Category } from "../../generated/prisma/enums";

export const CATEGORIES: Category[] = Object.values(Category);

const labels: Record<Category, string> = {
  MEAT_AND_FISH: "Meat and fish",
  EGGS_AND_DAIRY: "Eggs and dairy",
  VEGETABLES: "Vegetables",
  FRUIT: "Fruit",
  PANTRY: "Pantry",
  OTHER: "Other",
};

export function categoryLabel(category: Category): string {
  return labels[category];
}

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && value in Category;
}
