import { saleStock } from "@/lib/product-rules";
import { prisma } from "@/lib/prisma";
import { getUserIdFromRequest } from "@/lib/auth";

// Повторный запрос устанавливает количество, не увеличивая его повторно.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  return prisma.$transaction(async tx => {
    const order = await tx.order.findUnique({ where: { id }, include: { items: true } });
    if (!order || order.userId !== userId) return Response.json({ error: "Order not found" }, { status: 404 });
    const quantities = new Map<string, number>();
    for (const item of order.items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
    let added = 0;
    let skipped = 0;
    const now = Date.now();
    for (const [productId, quantity] of quantities) {
      const product = await tx.product.findUnique({ where: { id: productId } });
      const pack = await tx.cartItem.findUnique({ where: { userId_productId_isPack: { userId, productId, isPack: true } } });
      if (!product || quantity > 10_000 || quantity + (pack?.quantity ?? 0) > saleStock(product, now)) {
        skipped++;
        continue;
      }
      await tx.cartItem.upsert({
        where: { userId_productId_isPack: { userId, productId, isPack: false } },
        update: { quantity }, create: { userId, productId, quantity, isPack: false },
      });
      added++;
    }
    return Response.json({ ok: true, added, skipped });
  });
}
