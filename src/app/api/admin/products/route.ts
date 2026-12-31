import { existsOnSite } from "@/lib/product-feeds";
import { daysToExpiry, validGtin, productPictures } from "@/lib/product-rules";
import { prisma } from "@/lib/prisma";
import { verifyToken, getTokenFromRequest } from "@/lib/auth";
import { slugify } from "@/lib/slugify";

function checkAdmin(request: Request): boolean {
  const token = getTokenFromRequest(request);
  if (!token) return false;
  const payload = verifyToken(token);
  return !!payload && payload.role === "admin";
}

function validateProduct(body: Record<string, unknown>, previous?: { barcode: string; expirationDate: string }) {
  if (!Number.isFinite(Number(body.price)) || Number(body.price) <= 0) return "Цена должна быть больше нуля";
  if (body.inStock !== undefined && (!Number.isInteger(Number(body.inStock)) || Number(body.inStock) < 0 || Number(body.inStock) > 2_147_483_647)) {
    return "Проверьте остаток в штуках";
  }
  if (body.expirationDate !== undefined && previous?.expirationDate !== body.expirationDate &&
      (typeof body.expirationDate !== "string" || Number.isNaN(daysToExpiry(body.expirationDate)))) {
    return "Укажите срок годности в формате ДД.ММ.ГГГГ";
  }
  if (body.barcode !== undefined && body.barcode !== previous?.barcode &&
      (typeof body.barcode !== "string" || (body.barcode.trim() && !validGtin(body.barcode.trim())))) {
    return "Проверьте длину и контрольную цифру GTIN";
  }
}

export async function GET(request: Request) {
  if (!checkAdmin(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });

  const products = await prisma.product.findMany({
    orderBy: { createdAt: "desc" },
    include: { category: true },
  });
  return Response.json(products.map(product => ({
    ...product, hasPicture: productPictures(product).some(existsOnSite),
  })));
}

export async function POST(request: Request) {
  if (!checkAdmin(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });

  const body = await request.json();
  const { name, description, price, oldPrice, image, image2, image3, image4, inStock, packSize, expirationDate, brand, color, productType, categoryId, isFeatured, isWholesale, isImported, tags } = body;

  if (!name || !price || !categoryId) {
    return Response.json({ error: "Название, цена и категория обязательны" }, { status: 400 });
  }

  const error = validateProduct(body);
  if (error) return Response.json({ error }, { status: 400 });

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
      barcode: body.barcode?.trim() || "",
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
    if (body.ids !== undefined || body.expectedStock !== undefined) {
      const ids: string[] = body.ids;
      if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length ||
          !ids.every(id => typeof id === "string" && id && Number.isInteger(body.expectedStock?.[id]))) {
        return Response.json({ error: "Выберите товары и проверьте остатки" }, { status: 400 });
      }
      return prisma.$transaction(async tx => {
        const where = { id: { in: ids } };
        const rows = await tx.product.findMany({ where, select: { id: true, inStock: true } });
        if (rows.length !== ids.length || rows.some(row => row.inStock !== body.expectedStock[row.id])) {
          return Response.json({ error: "Остатки изменились. Обновите список и повторите сверку." }, { status: 409 });
        }
        const result = await tx.product.updateMany({ where, data: { inStock: body.bulkStock } });
        return Response.json({ updated: result.count });
      });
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

  const previous = await prisma.product.findUnique({ where: { id }, select: { barcode: true, expirationDate: true } });
  if (!previous) return Response.json({ error: "Товар не найден" }, { status: 404 });
  const error = validateProduct(body, previous);
  if (error) return Response.json({ error }, { status: 400 });
  const product = await prisma.product.update({
    where: { id },
    data: {
      barcode: body.barcode?.trim(),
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
