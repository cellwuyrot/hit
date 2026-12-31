import type { Metadata } from "next";
import type { CatalogQuery } from "./storefront-navigation";

export const CATALOG_PAGE_SIZE = 16;
export const SITE_URL = "https://tophitt.ru";

export function catalogPage(value: string | undefined): number | null {
  if (value === undefined) return 1;
  if (!/^\d+$/.test(value)) return null;
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 && (page - 1) * CATALOG_PAGE_SIZE <= 2147483647 ? page : null;
}

export function pageExists(page: number, totalItems: number) {
  return page <= Math.max(1, Math.ceil(totalItems / CATALOG_PAGE_SIZE));
}

export function listingHref(pathname: string, query: CatalogQuery, page?: number) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (page !== undefined && key === "page") continue;
    for (const entry of Array.isArray(value) ? value : [value]) if (entry !== undefined) params.append(key, entry);
  }
  if (page !== undefined && page > 1) params.set("page", String(page));
  return pathname + (params.size ? "?" + params : "");
}

const filterKeys = ["search", "collection", "priceFrom", "priceTo", "brands", "brand", "types", "colors", "category"] as const;

export function listingSeo(pathname: string, query: Record<string, string | undefined>, page: number) {
  const filters: Record<string, string> = {};
  for (const key of filterKeys) if (query[key]?.trim()) filters[key] = query[key]!.trim();
  if (query.sort && query.sort !== "popular") filters.sort = query.sort;
  const canonical = SITE_URL + listingHref(pathname, filters, page);
  return { canonical, index: Object.keys(filters).length === 0 };
}

export function listingMetadata(pathname: string, query: Record<string, string | undefined>, page: number, title: string, description: string): Metadata {
  const seo = listingSeo(pathname, query, page);
  const suffix = page > 1 ? " — страница " + page : "";
  return {
    title: title + suffix, description: description + suffix,
    alternates: { canonical: seo.canonical },
    robots: { index: seo.index, follow: true },
    openGraph: { title: title + suffix, description: description + suffix, url: seo.canonical, locale: "ru_RU", type: "website" },
  };
}

// Второй ключ делает границы страниц устойчивыми при одинаковой цене, имени или дате.
export function catalogOrder(sort: string): Record<string, "asc" | "desc">[] {
  const primary: Record<string, "asc" | "desc"> = sort === "price_asc" ? { price: "asc" as const }
    : sort === "price_desc" ? { price: "desc" as const }
    : sort === "name" ? { name: "asc" as const } : { createdAt: "desc" as const };
  return [primary, { id: "asc" }];
}
