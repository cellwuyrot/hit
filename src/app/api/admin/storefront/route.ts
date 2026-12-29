import { getTokenFromRequest, verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listStorefrontCategories, readStorefrontSettings } from "@/lib/storefront-data";
import { normalizeStorefrontSettings, storefrontSettingsSlug } from "@/lib/storefront-settings";

function isAdmin(request: Request) {
  const token = getTokenFromRequest(request);
  return !!token && verifyToken(token)?.role === "admin";
}

export async function GET(request: Request) {
  if (!isAdmin(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });

  const [settings, categories, products, stories] = await Promise.all([
    readStorefrontSettings(),
    listStorefrontCategories(),
    prisma.product.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.news.findMany({
      where: { published: true, image: { not: "" } },
      select: { id: true, title: true }, orderBy: { createdAt: "desc" },
    }),
  ]);
  return Response.json({
    settings, categories: categories.map(({ id, name }) => ({ id, name })), products,
    stories: stories.map(({ id, title }) => ({ id, name: title })),
    previewAvailable: process.env.TOPHITT_STOREFRONT_PREVIEW === "1",
  });
}

export async function PUT(request: Request) {
  if (!isAdmin(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Некорректные настройки" }, { status: 400 });
  }

  const settings = normalizeStorefrontSettings(body);
  const content = JSON.stringify(settings);
  await prisma.sitePage.upsert({
    where: { slug: storefrontSettingsSlug },
    update: { content },
    create: { slug: storefrontSettingsSlug, title: "Настройки главной", content },
  });
  return Response.json(settings);
}
