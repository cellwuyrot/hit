import { saleStock } from "@/lib/product-rules";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const { name, phone, productId, quantity = 1 } = await req.json().catch(() => null) ?? {};
  if (typeof name !== "string" || !name.trim() || typeof phone !== "string" || !phone.trim() ||
      typeof productId !== "string" || !Number.isInteger(quantity) || quantity < 1 || quantity > 10_000) {
    return NextResponse.json({ error: "Проверьте имя, телефон, товар и количество" }, { status: 400 });
  }
  return prisma.$transaction(async tx => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product || quantity > saleStock(product)) {
      return NextResponse.json({ error: "Товар недоступен в этом количестве" }, { status: 409 });
    }
    const order = await tx.quickOrder.create({
      data: { name, phone, productId, productName: product.name, quantity },
    });
    return NextResponse.json({ success: true, orderId: order.id });
  });
}
