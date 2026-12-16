import { prisma } from "@/lib/prisma";
import { getItemView } from "@/domain/items/queries";
import { deleteRecord, patchListItem, removeListItem } from "@/domain/items/update";
import { parseId, parseJsonBody, requireFound, withErrors } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = withErrors<Ctx>(async (_req, ctx) => {
  const id = parseId((await ctx.params).id, "Item not found.");
  const item = requireFound(await getItemView(prisma, id), "Item not found.");
  return Response.json({ item });
});

export const PATCH = withErrors<Ctx>(async (req, ctx) => {
  const id = parseId((await ctx.params).id, "Item not found.");
  const body = await parseJsonBody(req);
  const result = await patchListItem(prisma, id, body);
  return Response.json(result);
});

export const DELETE = withErrors<Ctx>(async (req, ctx) => {
  const id = parseId((await ctx.params).id, "Item not found.");
  const scope = new URL(req.url).searchParams.get("scope");
  if (scope === "record") {
    await deleteRecord(prisma, id);
  } else {
    await removeListItem(prisma, id);
  }
  return new Response(null, { status: 204 });
});
