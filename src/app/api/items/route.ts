import { prisma } from "@/lib/prisma";
import { addListItem } from "@/domain/items/add";
import { listItems } from "@/domain/items/queries";
import { parseJsonBody, withErrors } from "@/lib/http";

export const GET = withErrors(async (req) => {
  const params = new URL(req.url).searchParams;
  const items = await listItems(prisma, {
    state: params.get("state"),
    storeId: params.get("storeId"),
    search: params.get("search"),
    order: params.get("order"),
  });
  return Response.json({ items });
});

export const POST = withErrors(async (req) => {
  const body = await parseJsonBody(req);
  const result = await addListItem(prisma, body);
  if (!result.created) {
    return Response.json({ warning: result.warning }, { status: 409 });
  }
  return Response.json({ item: result.item }, { status: 201 });
});
