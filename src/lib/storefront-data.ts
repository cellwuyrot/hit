import { prisma } from "@/lib/prisma";
import { normalizeStorefrontSettings, storefrontSettingsSlug } from "./storefront-settings";
import { newsPlainText } from "./sanitizeRichText";

const productFields = {
  id: true, name: true, slug: true, brand: true, price: true, oldPrice: true, image: true,
  inStock: true, weight: true, volume: true, isFeatured: true,
  category: { select: { slug: true } },
} as const;
const available = { inStock: { gt: 0 }, price: { gt: 0 } };

export function listStorefrontCategories() {
  return prisma.category.findMany({
    where: {
      parentId: null,
      OR: [{ products: { some: available } }, { children: { some: { products: { some: available } } } }],
    },
    select: { id: true, slug: true, name: true, children: { select: { id: true } } },
    orderBy: [{ order: "asc" }, { id: "asc" }],
  });
}

export async function readStorefrontSettings() {
  const saved = await prisma.sitePage.findUnique({ where: { slug: storefrontSettingsSlug }, select: { content: true } });
  try {
    return normalizeStorefrontSettings(saved ? JSON.parse(saved.content) : null);
  } catch {
    return normalizeStorefrontSettings(null);
  }
}

export async function loadStorefront() {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 29);
  const since = cutoff.toISOString().slice(0, 10);
  const [settings, categories, visits] = await Promise.all([
    readStorefrontSettings(),
    listStorefrontCategories(),
    // Учитываем первую категорию в URL и один визит человека в день, включая подкатегории.
    prisma.$queryRaw<{ slug: string; total: number }[]>`
      WITH paths AS (
        SELECT substr(path, 10) AS tail, date, visitorId
        FROM PageView
        WHERE date >= ${since} AND path LIKE '/catalog/%' AND visitorId NOT IN ('', 'unknown')
      ), category_visits AS (
        SELECT substr(tail, 1, instr(tail || '/', '/') - 1) AS slug, date, visitorId
        FROM paths
        GROUP BY slug, date, visitorId
      )
      SELECT slug, CAST(count(*) AS REAL) AS total FROM category_visits GROUP BY slug
    `,
  ]);
  const popularity = new Map(visits.map(row => [row.slug, row.total]));
  const ranked = categories.filter(category => (popularity.get(category.slug) ?? 0) > 0)
    .sort((a, b) => popularity.get(b.slug)! - popularity.get(a.slug)!);
  const fallback = settings.fallbackCategories.flatMap(id => categories.find(category => category.id === id) || []);
  const ordered = [...new Set([...ranked.slice(0, 3), ...fallback, ...categories])];
  const byCategory = new Map(categories.map(category => [category.id, category]));
  const selectedCollections = settings.collections.length
    ? settings.collections
    : categories.slice(0, 1).map(category => ({ categoryId: category.id, title: "" }));

  const [recommendations, stories, collections] = await Promise.all([
    prisma.product.findMany({
      where: {
        ...available,
        ...(settings.recommendationIds.length ? { id: { in: settings.recommendationIds } } : { isFeatured: true }),
      },
      take: 5, select: productFields, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    }),
    prisma.news.findMany({
      where: {
        published: true, image: { not: "" },
        ...(settings.storyIds.length ? { id: { in: settings.storyIds } } : {}),
      },
      take: settings.storyIds.length || 6,
      select: { id: true, title: true, slug: true, excerpt: true, content: true, image: true, type: true },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    }),
    Promise.all(selectedCollections.map(async entry => {
      const category = byCategory.get(entry.categoryId);
      if (!category) return null;
      const products = await prisma.product.findMany({
        where: { ...available, categoryId: { in: [category.id, ...category.children.map(child => child.id)] } },
        take: 25, select: productFields,
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      });
      return products.length ? { slug: category.slug, name: entry.title || category.name, products } : null;
    })),
  ]);

  function selectedOrder<T extends { id: string }>(rows: T[], ids: string[]) {
    if (!ids.length) return rows;
    const indexed = new Map(rows.map(row => [row.id, row]));
    return ids.flatMap(id => indexed.get(id) ?? []);
  }
  const toCard = ({ category, ...product }: (typeof recommendations)[number]) =>
    ({ ...product, categorySlug: category.slug });

  return {
    settings,
    categories: ordered.map(({ id, slug, name }) => ({ id, slug, name })),
    recommendations: selectedOrder(recommendations, settings.recommendationIds).map(toCard),
    stories: selectedOrder(stories, settings.storyIds).map(item => ({ ...item, content: newsPlainText(item.content), excerpt: newsPlainText(item.excerpt) })),
    collections: collections.flatMap(item => item ? [{ ...item, products: item.products.map(toCard) }] : []),
  };
}
