import { prisma } from "@/lib/prisma";
import { getAdminSummary } from "@/domain/admin/summary";
import { withErrors } from "@/lib/http";

export const GET = withErrors(async () => {
  const summary = await getAdminSummary(prisma);
  return Response.json({ summary });
});
