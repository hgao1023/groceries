import { prisma } from "@/lib/prisma";
import { createStore, listStores } from "@/domain/stores/storeService";
import { parseJsonBody, withErrors } from "@/lib/http";

export const GET = withErrors(async () => {
  const stores = await listStores(prisma);
  return Response.json({ stores });
});

export const POST = withErrors(async (req) => {
  const body = await parseJsonBody(req);
  const store = await createStore(prisma, body);
  return Response.json({ store }, { status: 201 });
});
