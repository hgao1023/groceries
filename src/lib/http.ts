import { Prisma } from "../generated/prisma/client";
import { AppError } from "../domain/shared/errors";

export function withErrors<Ctx>(
  handler: (req: Request, ctx: Ctx) => Promise<Response>,
): (req: Request, ctx: Ctx) => Promise<Response> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (error) {
      if (error instanceof AppError) {
        return Response.json(
          { error: { code: error.code, message: error.message } },
          { status: error.status },
        );
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          return Response.json(
            { error: { code: "DUPLICATE", message: "That name is already in use." } },
            { status: 409 },
          );
        }
        if (error.code === "P2025") {
          return Response.json(
            { error: { code: "NOT_FOUND", message: "Not found." } },
            { status: 404 },
          );
        }
      }
      console.error(error);
      return Response.json(
        { error: { code: "INTERNAL", message: "Something went wrong." } },
        { status: 500 },
      );
    }
  };
}

export async function parseJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "BAD_REQUEST", "Request body must be valid JSON.");
  }
}

export function parseId(raw: string, notFoundMessage: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(404, "NOT_FOUND", notFoundMessage);
  }
  return id;
}

export function requireFound<T>(value: T | null, notFoundMessage: string): T {
  if (value === null) {
    throw new AppError(404, "NOT_FOUND", notFoundMessage);
  }
  return value;
}
