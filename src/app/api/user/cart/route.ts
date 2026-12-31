import { saleStock, withSaleStock } from "@/lib/product-rules";
import { prisma } from "@/lib/prisma";
import { getUserIdFromRequest } from "@/lib/auth";

const MAX_QUANTITY = 10_000;

function getUserId(request: Request): string | null {
  return getUserIdFromRequest(request);
}

/**
 * Количество должно быть целым положительным числом.
 * Раньше использовалось `quantity || 1`, из-за чего отрицательные значения
 * (`-5 || 1` === -5) проходили насквозь и уменьшали сумму заказа.
 */
function parseQuantity(value: unknown, fallback = 1): number | null {
  if (value === undefined || value === null || value === "") return fallback;
  const qty = Number(value);
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QUANTITY) return null;
  return qty;
}

export async function GET(request: Request) {
  const userId = getUserId(request);
  if (!userId) return Response.json({ error: "Не авторизован" }, { status: 401 });

  const items = await prisma.cartItem.findMany({
    where: { userId },
    include: { product: { include: { category: true } } },
    orderBy: { product: { name: "asc" } },
  });
  const now = Date.now();
  return Response.json(items.map(item => ({ ...item, product: withSaleStock(item.product, now) })));
}

async function saveItem(request: Request, increment: boolean) {
  const userId = getUserId(request);
  if (!userId) return Response.json({ error: "Не авторизован" }, { status: 401 });
  const { productId, quantity, isPack = false } = await request.json().catch(() => null) ?? {};
  const qty = parseQuantity(quantity, increment ? 1 : 0);
  if (typeof productId !== "string" || typeof isPack !== "boolean" || !qty) {
    return Response.json({ error: "Проверьте товар и количество" }, { status: 400 });
  }

  return prisma.$transaction(async tx => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product) return Response.json({ error: "Товар не найден" }, { status: 404 });
    const rows = await tx.cartItem.findMany({ where: { userId, productId } });
    const current = rows.find(row => row.isPack === isPack);
    if (!increment && !current) return Response.json({ error: "Товар удалён из корзины" }, { status: 404 });
    const units = increment ? (current?.quantity ?? 0) + qty : qty;
    if (isPack && (!product.packSize || product.packSize <= 1 || units % product.packSize !== 0)) {
      return Response.json({ error: "Количество должно быть кратно упаковке" }, { status: 400 });
    }
    const other = rows.find(row => row.isPack !== isPack)?.quantity ?? 0;
    if (units > MAX_QUANTITY || units + other > saleStock(product)) {
      return Response.json({ error: "Товар недоступен в этом количестве" }, { status: 409 });
    }
    const key = { userId, productId, isPack };
    const item = await tx.cartItem.upsert({
      where: { userId_productId_isPack: key },
      update: { quantity: units },
      create: { ...key, quantity: units },
      include: { product: true },
    });
    return Response.json(item);
  });
}

export function POST(request: Request) { return saveItem(request, true); }
export function PUT(request: Request) { return saveItem(request, false); }

export async function DELETE(request: Request) {
  const userId = getUserId(request);
  if (!userId) return Response.json({ error: "Не авторизован" }, { status: 401 });

  const { productId, isPack } = await request.json();
  if (productId) {
    const pack = isPack !== undefined ? !!isPack : false;
    await prisma.cartItem.deleteMany({ where: { userId, productId, isPack: pack } });
  } else {
    await prisma.cartItem.deleteMany({ where: { userId } });
  }
  return Response.json({ ok: true });
}
