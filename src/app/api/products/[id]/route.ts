import { prisma } from "@/lib/prisma";
import { deleteProduct, getProduct, updateProduct } from "@/domain/products/productService";
import { parseId, parseJsonBody, requireFound, withErrors } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = withErrors<Ctx>(async (_req, ctx) => {
  const id = parseId((await ctx.params).id, "Product not found.");
  const product = requireFound(await getProduct(prisma, id), "Product not found.");
  return Response.json({ product });
});

export const PATCH = withErrors<Ctx>(async (req, ctx) => {
  const id = parseId((await ctx.params).id, "Product not found.");
  const body = await parseJsonBody(req);
  const product = await updateProduct(prisma, id, body);
  return Response.json({ product });
});

export const DELETE = withErrors<Ctx>(async (_req, ctx) => {
  const id = parseId((await ctx.params).id, "Product not found.");
  await deleteProduct(prisma, id);
  return new Response(null, { status: 204 });
});
