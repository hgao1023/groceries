import { prisma } from "@/lib/prisma";
import { deleteStore, getStore, renameStore } from "@/domain/stores/storeService";
import { parseId, parseJsonBody, requireFound, withErrors } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = withErrors<Ctx>(async (_req, ctx) => {
  const id = parseId((await ctx.params).id, "Store not found.");
  const store = requireFound(await getStore(prisma, id), "Store not found.");
  return Response.json({ store });
});

export const PATCH = withErrors<Ctx>(async (req, ctx) => {
  const id = parseId((await ctx.params).id, "Store not found.");
  const body = await parseJsonBody(req);
  const store = await renameStore(prisma, id, body);
  return Response.json({ store });
});

export const DELETE = withErrors<Ctx>(async (_req, ctx) => {
  const id = parseId((await ctx.params).id, "Store not found.");
  await deleteStore(prisma, id);
  return new Response(null, { status: 204 });
});
