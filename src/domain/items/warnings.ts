import type { PrismaClient } from "../../generated/prisma/client";
import { ItemState } from "../../generated/prisma/enums";
import type { Item } from "../../generated/prisma/client";
import { dateToYmd, daysLeftYmd } from "../shared/dates";

export type AtHomeWarning = {
  atHomeCount: number;
  daysLeft: number | null;
  message: string;
};

export function buildAtHomeWarning(
  atHomeCount: number,
  daysLeft: number | null,
  productName: string,
): AtHomeWarning {
  let when = "";
  if (daysLeft !== null) {
    if (daysLeft < 0) {
      when = ` — the soonest is ${-daysLeft === 1 ? "a day" : `${-daysLeft} days`} past its date`;
    } else if (daysLeft === 0) {
      when = " — the soonest runs out today";
    } else {
      when = ` — the soonest runs out in ${daysLeft === 1 ? "a day" : `${daysLeft} days`}`;
    }
  }
  return {
    atHomeCount,
    daysLeft,
    message: `You still have ${productName} at home (${atHomeCount})${when}.`,
  };
}

export async function atHomeWarning(
  db: PrismaClient,
  productId: number,
  productName: string,
  today: Date,
): Promise<AtHomeWarning | null> {
  const atHome = await db.item.findMany({
    where: { productId, state: ItemState.AT_HOME },
    select: { useBy: true },
  });
  if (atHome.length === 0) return null;
  const todayYmd = dateToYmd(today);
  const daysLeft = atHome
    .filter((item): item is Item & { useBy: Date } => item.useBy !== null)
    .map((item) => daysLeftYmd(dateToYmd(item.useBy), todayYmd))
    .reduce<number | null>((min, days) => (min === null || days < min ? days : min), null);
  return buildAtHomeWarning(atHome.length, daysLeft, productName);
}
