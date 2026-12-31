import { prisma } from "./prisma";
import { daysToExpiry, hasSalePack } from "./product-rules";
import type { Prisma } from "@/generated/prisma/client";

// В старом каталоге даты хранятся текстом. Отбираем до пагинации и подсчёта.
export async function saleWhere(now = Date.now()): Promise<Prisma.ProductWhereInput> {
  const rows = await prisma.product.findMany({
    where: { expirationDate: { not: "" } },
    select: { id: true, expirationDate: true },
  });
  const blocked = rows.filter(row => !((daysToExpiry(row.expirationDate, now) ?? 0) >= 0));
  return { inStock: { gt: 0 }, price: { gt: 0 }, NOT: { id: { in: blocked.map(row => row.id) } } };
}

// Полные упаковки отбираются до ограничения результатов поиска и рекомендаций.
export async function salePackIds(now = Date.now()) {
  const rows = await prisma.product.findMany({
    where: { packSize: { gt: 1 }, inStock: { gt: 1 }, price: { gt: 0 } },
    select: { id: true, packSize: true, inStock: true, price: true, expirationDate: true },
  });
  return rows.filter(row => hasSalePack(row, now)).map(row => row.id);
}

export async function packWhere(now = Date.now()): Promise<Prisma.ProductWhereInput> {
  return { id: { in: await salePackIds(now) } };
}
