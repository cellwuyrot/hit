import { prisma } from "@/lib/prisma";
import { verifyToken, getTokenFromRequest } from "@/lib/auth";

function checkAdmin(request: Request): boolean {
  const token = getTokenFromRequest(request);
  if (!token) return false;
  const payload = verifyToken(token);
  return !!payload && payload.role === "admin";
}

type ImageUpdate = { productId: string; image: string };

export async function POST(request: Request) {
  if (!checkAdmin(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });

  try {
    const body = await request.json();
    const items = body?.items;
    const replaceExisting = body?.replaceExisting === true;

    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      return Response.json({ error: "За один запрос можно привязать от 1 до 100 изображений" }, { status: 400 });
    }

    const updates: ImageUpdate[] = [];
    const seenProductIds = new Set<string>();
    for (const item of items) {
      if (
        !item ||
        typeof item.productId !== "string" ||
        item.productId.length > 100 ||
        typeof item.image !== "string" ||
        !/^\/api\/uploads\/[A-Za-z0-9._-]+$/.test(item.image) ||
        seenProductIds.has(item.productId)
      ) {
        return Response.json({ error: "Некорректные или повторяющиеся данные изображения" }, { status: 400 });
      }
      seenProductIds.add(item.productId);
      updates.push({ productId: item.productId, image: item.image });
    }

    const results = await prisma.$transaction(
      updates.map(({ productId, image }) =>
        prisma.product.updateMany({
          where: {
            id: productId,
            ...(replaceExisting ? {} : { image: "" }),
          },
          data: { image },
        }),
      ),
    );

    const updated = results.reduce((total, result) => total + result.count, 0);
    return Response.json({ updated, skipped: updates.length - updated });
  } catch (error) {
    console.error("Product image association error:", error);
    return Response.json({ error: "Не удалось привязать изображения к товарам" }, { status: 500 });
  }
}