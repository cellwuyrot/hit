import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { getCategoryPath } from "@/lib/slugify";
import { productHref } from "@/lib/storefront-navigation";
import { SITE_URL } from "@/lib/catalog-seo";

// Карта должна отражать текущие товары и опубликованные кампании, а не данные сборки.
export const dynamic = "force-dynamic";

const BASE_URL = SITE_URL;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, products, news, campaigns] = await Promise.all([
    prisma.category.findMany({
      where: { OR: [{ products: { some: {} } }, { children: { some: { products: { some: {} } } } }] },
      select: { slug: true, parent: { select: { slug: true } } },
    }),
    prisma.product.findMany({ select: { slug: true, updatedAt: true } }),
    prisma.news.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } }),
    prisma.campaign.findMany({ where: { published: true, allowIndex: true }, select: { slug: true, updatedAt: true } }),
  ]);

  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${BASE_URL}/catalog`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/delivery` },
    { url: `${BASE_URL}/contacts` },
    { url: `${BASE_URL}/returns` },
    { url: `${BASE_URL}/import` },
    { url: `${BASE_URL}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/wholesale`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/presentation`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/news`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE_URL}/privacy` },
  ];

  const categoryPages: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: BASE_URL + getCategoryPath(cat),
    changeFrequency: "daily" as const,
    priority: 0.8,
  }));

  const productPages: MetadataRoute.Sitemap = products.map((p) => ({
    url: BASE_URL + productHref(p.slug),
    lastModified: p.updatedAt,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  const newsPages: MetadataRoute.Sitemap = news.map((n) => ({
    url: `${BASE_URL}/news/${encodeURIComponent(n.slug)}`,
    lastModified: n.updatedAt,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  const campaignPages: MetadataRoute.Sitemap = campaigns.map(c => ({ url: `${BASE_URL}/campaign/${encodeURIComponent(c.slug)}`, lastModified: c.updatedAt }));
  return [...staticPages, ...categoryPages, ...productPages, ...newsPages, ...campaignPages];
}
