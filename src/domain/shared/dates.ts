import { AppError } from "./errors";

export type Ymd = string;

const YMD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function todayYmd(): Ymd {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function parseYmd(raw: unknown, label = "Date"): Ymd {
  if (typeof raw !== "string" || !YMD_PATTERN.test(raw)) {
    throw new AppError(422, "VALIDATION", `${label} must be a date like 2026-12-31.`);
  }
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) {
    throw new AppError(422, "VALIDATION", `${label} must be a real calendar date.`);
  }
  return raw;
}

export function ymdToDate(ymd: Ymd): Date {
  return new Date(`${ymd}T00:00:00Z`);
}

export function addDaysYmd(ymd: Ymd, days: number): Ymd {
  const date = ymdToDate(ymd);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatYmd(ymd: Ymd): string {
  return ymdToDate(ymd).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function dateToYmd(date: Date): Ymd {
  return date.toISOString().slice(0, 10);
}

export function daysLeftYmd(useBy: Ymd, today: Ymd): number {
  return Math.round((ymdToDate(useBy).getTime() - ymdToDate(today).getTime()) / 86_400_000);
}

export function daysBetweenYmd(from: Ymd, to: Ymd): number {
  return daysLeftYmd(to, from);
}

export function describeDaysLeft(days: number): string {
  if (days < 0) {
    return `${-days} ${-days === 1 ? "day" : "days"} past its date`;
  }
  if (days === 0) return "runs out today";
  return days === 1 ? "1 day left" : `${days} days left`;
}

export const EAT_FIRST_DAYS = 3;

export type DaysTone = "danger" | "warn" | "good";

export function daysTone(days: number | null): DaysTone | null {
  if (days === null) return null;
  if (days < 0) return "danger";
  if (days <= EAT_FIRST_DAYS) return "warn";
  return "good";
}

export const DAYS_TONE_CLASS: Record<DaysTone, string> = {
  danger: "text-danger",
  warn: "text-warn",
  good: "text-good",
};
