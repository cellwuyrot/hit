import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withSaleStock } from "@/lib/product-rules";
import { salePackIds } from "@/lib/availability";
import { expandSearchQuery, searchFTS5, buildSearchConditions } from "@/lib/smartSearch";

const select = { id: true, name: true, slug: true, price: true, image: true, inStock: true,
  expirationDate: true, packSize: true, category: { select: { name: true, slug: true } } } as const;

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q || q.length < 2) return NextResponse.json([]);
  const terms = await expandSearchQuery(q);
  const packIds = req.nextUrl.searchParams.get("mode") === "wholesale" ? await salePackIds() : undefined;
  const ftsIds = searchFTS5(terms, 10, packIds);
  let products;
  if (ftsIds.length) {
    products = await prisma.product.findMany({ where: { id: { in: ftsIds } }, select });
    const ranks = new Map(ftsIds.map((id, index) => [id, index]));
    products.sort((a, b) => (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0));
  } else {
    products = await prisma.product.findMany({
      where: { OR: buildSearchConditions(terms), ...(packIds ? { id: { in: packIds } } : {}) },
      select, take: 10, orderBy: [{ isFeatured: "desc" }, { id: "asc" }],
    });
  }
  const now = Date.now();
  return NextResponse.json(products.map(product => withSaleStock(product, now)));
}
