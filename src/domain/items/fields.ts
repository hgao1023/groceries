import { AppError } from "../shared/errors";

const MAX_NOTE_LENGTH = 200;

export function parseNote(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") {
    throw new AppError(422, "VALIDATION", "Note must be text.");
  }
  const note = raw.trim();
  if (note.length > MAX_NOTE_LENGTH) {
    throw new AppError(422, "VALIDATION", `Note is too long (max ${MAX_NOTE_LENGTH} characters).`);
  }
  return note === "" ? null : note;
}

export function parseStoreId(raw: unknown): number | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === "") return null;
  const id = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(422, "VALIDATION", "The store is invalid.");
  }
  return id;
}
