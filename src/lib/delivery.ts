import { prisma } from "./prisma";
import { DEFAULT_DELIVERY_TERMS } from "./order-options";

export async function readDeliveryTerms() {
  const page = await prisma.sitePage.findUnique({ where: { slug: "delivery_terms" }, select: { content: true } });
  return page?.content.trim() || DEFAULT_DELIVERY_TERMS;
}
