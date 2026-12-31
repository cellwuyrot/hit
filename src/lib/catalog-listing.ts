import { cache } from "react";
import { prisma } from "./prisma";
import { catalogFacet } from "./catalog-labels";
import { catalogSearchWhere } from "./catalog-search";
import { saleWhere } from "./availability";
import { withSaleStock } from "./product-rules";

// Метаданные и выдача используют один отбор и один снимок количества в запросе.
export const readCatalogListing = cache(async (queryJson: string, categoryIdsJson?: string) => {
  const query: Record<string, string | undefined> = JSON.parse(queryJson);
  const categoryIds: string[] | undefined = categoryIdsJson ? JSON.parse(categoryIdsJson) : undefined;
  const scope = categoryIds ? { categoryId: { in: categoryIds } } : {};
  const where: Record<string, unknown> = { ...await catalogSearchWhere(query.search?.trim()), ...scope };
  const now = Date.now();
  if (query.collection === "stock") where.AND = [await saleWhere(now)];
  if (query.collection === "sale") where.oldPrice = { gt: prisma.product.fields.price };
  if (query.collection === "new") where.createdAt = { gte: new Date(now - 7 * 86400000) };
  const price: Record<string, number> = {};
  for (const [key, field] of [["priceFrom", "gte"], ["priceTo", "lte"]]) {
    if (query[key]?.trim() && Number.isFinite(Number(query[key])) && Number(query[key]) >= 0) price[field] = Number(query[key]);
  }
  if (Object.keys(price).length) where.price = price;
  const rows = await prisma.product.findMany({ where: scope, select: { brand: true, productType: true, color: true, price: true, inStock: true, expirationDate: true } });
  const products = rows.map(product => withSaleStock(product, now));
  const brands = query.brands?.split(",").filter(Boolean);
  const types = query.types?.split(",").filter(Boolean);
  const colors = query.colors?.split(",").filter(Boolean);
  const brandFacet = catalogFacet(products.map(product => product.brand), brands);
  const typeFacet = catalogFacet(products.map(product => product.productType), types);
  if (brands?.length) where.brand = { in: brandFacet.matches };
  if (types?.length) where.productType = { in: typeFacet.matches };
  if (colors?.length) where.color = { in: colors };
  const totalCount = await prisma.product.count({ where });
  return { where, products, brandFacet, typeFacet, totalCount, now };
});
