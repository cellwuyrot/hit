import { prisma } from "@/lib/prisma";
import { verifyToken, getTokenFromRequest } from "@/lib/auth";
import { slugify } from "@/lib/slugify";

function checkAdmin(request: Request): boolean {
  const token = getTokenFromRequest(request);
  if (!token) return false;
  const payload = verifyToken(token);
  return !!payload && payload.role === "admin";
}

export async function GET(request: Request) {
  if (!checkAdmin(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });

  const products = await prisma.product.findMany({
    orderBy: { createdAt: "desc" },
    include: { category: true },
  });
  return Response.json(products);
}

export async function POST(request: Request) {
  if (!checkAdmin(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });

  const body = await request.json();
  const { name, description, price, oldPrice, image, image2, image3, image4, inStock, packSize, expirationDate, brand, color, productType, categoryId, isFeatured, isWholesale, isImported, tags } = body;

  if (!name || !price || !categoryId) {
    return Response.json({ error: "Название, цена и категория обязательны" }, { status: 400 });
  }

  let slug = slugify(name);
  const existing = await prisma.product.findFirst({ where: { slug } });
  if (existing) {
    let counter = 2;
    while (await prisma.product.findFirst({ where: { slug: `${slug}-${counter}` } })) {
      counter++;
    }
    slug = `${slug}-${counter}`;
  }
  const product = await prisma.product.create({
    data: {
      name, slug, description: description || "", price: Number(price),
      oldPrice: oldPrice ? Number(oldPrice) : null, image: image || "", image2: image2 || "", image3: image3 || "", image4: image4 || "",
      inStock: Number(inStock) || 0, packSize: packSize ? Number(packSize) : null,
      expirationDate: expirationDate || "", brand: brand || "", color: color || "",
      productType: productType || "", categoryId, isFeatured: !!isFeatured,
      isWholesale: !!isWholesale, isImported: !!isImported, tags: tags || "",
    },
  });
  return Response.json(product, { status: 201 });
}

export async function PUT(request: Request) {
  if (!checkAdmin(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });

  const body = await request.json();

  if (typeof body.id === "string" && typeof body.isFeatured === "boolean" && body.featuredOnly === true) {
    const product = await prisma.product.update({ where: { id: body.id }, data: { isFeatured: body.isFeatured } });
    return Response.json(product);
  }
  // Bulk stock update for all products
  if (body.bulkStock !== undefined) {
    if (!Number.isInteger(body.bulkStock) || body.bulkStock < 0 || body.bulkStock > 2_147_483_647) {
      return Response.json({ error: "Укажите целый неотрицательный остаток" }, { status: 400 });
    }
    const result = await prisma.product.updateMany({
      data: { inStock: body.bulkStock },
    });
    return Response.json({ success: true, updated: result.count });
  }

  // Bulk category assignment
  if (body.ids && body.categoryId) {
    const result = await prisma.product.updateMany({
      where: { id: { in: body.ids } },
      data: { categoryId: body.categoryId },
    });
    return Response.json({ success: true, updated: result.count });
  }

  const { id, name, description, price, oldPrice, image, image2, image3, image4, inStock, packSize, expirationDate, brand, color, productType, categoryId, isFeatured, isWholesale, isImported, tags } = body;

  if (!id || !name || !price || !categoryId) {
    return Response.json({ error: "Обязательные поля не заполнены" }, { status: 400 });
  }

  const product = await prisma.product.update({
    where: { id },
    data: {
      name, description: description || "", price: Number(price),
      oldPrice: oldPrice ? Number(oldPrice) : null, image: image || "",
      ...(image2 !== undefined ? { image2: image2 || "" } : {}), ...(image3 !== undefined ? { image3: image3 || "" } : {}), ...(image4 !== undefined ? { image4: image4 || "" } : {}),
      ...(inStock !== undefined ? { inStock: Number(inStock) || 0 } : {}), ...(packSize !== undefined ? { packSize: packSize ? Number(packSize) : null } : {}),
      ...(expirationDate !== undefined ? { expirationDate: expirationDate || "" } : {}), ...(brand !== undefined ? { brand: brand || "" } : {}), ...(color !== undefined ? { color: color || "" } : {}),
      ...(productType !== undefined ? { productType: productType || "" } : {}), categoryId, ...(isFeatured !== undefined ? { isFeatured: !!isFeatured } : {}),
      ...(isWholesale !== undefined ? { isWholesale: !!isWholesale } : {}), ...(isImported !== undefined ? { isImported: !!isImported } : {}), ...(tags !== undefined ? { tags: tags || "" } : {}),
    },
  });
  return Response.json(product);
}

export async function DELETE(request: Request) {
  if (!checkAdmin(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const requested = Array.isArray(body?.ids) ? body.ids : [body?.id];
  if (!requested.length || !requested.every((id: unknown) => typeof id === "string" && id.trim())) {
    return Response.json({ error: "Выберите товары для удаления" }, { status: 400 });
  }
  const ids = [...new Set<string>(requested)];
  try {
    return await prisma.$transaction(async (tx) => {
      const protectedProducts = await tx.product.findMany({
        where: { id: { in: ids }, OR: [{ orderItems: { some: {} } }, { campaigns: { some: {} } }] },
        select: { name: true },
        take: 5,
      });
      if (protectedProducts.length) {
        const names = protectedProducts.map((product) => product.name).join(", ");
        return Response.json({ error: `Удаление отменено. Товары используются в заказах или подборках: ${names}. Для товаров из заказов можно установить остаток 0.` }, { status: 409 });
      }
      const result = await tx.product.deleteMany({ where: { id: { in: ids }, orderItems: { none: {} }, campaigns: { none: {} } } });
      if (!result.count) return Response.json({ error: "Товары уже удалены или отсутствуют" }, { status: 404 });
      await tx.wishlistItem.deleteMany({ where: { productId: { in: ids } } });
      await tx.stockAlert.deleteMany({ where: { productId: { in: ids } } });
      return Response.json({ deleted: result.count });
    });
  } catch (error) {
    console.error("Product deletion failed", error);
    return Response.json({ error: "Удаление не выполнено. Обновите список товаров и повторите попытку." }, { status: 409 });
  }
}
