import { expandSearchQuery, searchFTS5, buildSearchConditions } from "./smartSearch";
import type { Prisma } from "@/generated/prisma/client";

export async function catalogSearchWhere(search?: string): Promise<Prisma.ProductWhereInput> {
  if (!search?.trim()) return {};
  const terms = await expandSearchQuery(search.trim());
  const ids = searchFTS5(terms, -1);
  return ids.length ? { id: { in: ids } } : { OR: buildSearchConditions(terms) as Prisma.ProductWhereInput[] };
}
