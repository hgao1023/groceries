import { prisma } from "@/lib/prisma";
import { createProduct, listProducts } from "@/domain/products/productService";
import { parseJsonBody, withErrors } from "@/lib/http";

export const GET = withErrors(async (req) => {
  const params = new URL(req.url).searchParams;
  const products = await listProducts(prisma, {
    search: params.get("search"),
    category: params.get("category"),
    usualStoreId: params.get("usualStoreId"),
  });
  return Response.json({ products });
});

export const POST = withErrors(async (req) => {
  const body = await parseJsonBody(req);
  const product = await createProduct(prisma, body);
  return Response.json({ product }, { status: 201 });
});
