import { AppError } from "./errors";

export function recordOf(body: unknown): Record<string, unknown> {
  return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

export function parseName(raw: unknown, label: string, maxLength: number): string {
  if (typeof raw !== "string") {
    throw new AppError(422, "VALIDATION", `${label} is required.`);
  }
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length === 0) {
    throw new AppError(422, "VALIDATION", `${label} can't be empty.`);
  }
  if (name.length > maxLength) {
    throw new AppError(422, "VALIDATION", `${label} is too long (max ${maxLength} characters).`);
  }
  return name;
}
