export type StorefrontMode = "retail" | "wholesale";
export type CatalogQuery = Record<string, string | string[] | undefined>;

export function singleSearchParams(query: CatalogQuery): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(query).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
}

export function productHref(slug: string, mode: StorefrontMode = "retail") {
  return "/product/" + encodeURIComponent(slug) + (mode === "wholesale" ? "?mode=wholesale" : "");
}

export function categoryHref(category: { slug: string; parent?: { slug: string } | null }, mode: StorefrontMode = "retail") {
  return mode === "wholesale"
    ? "/wholesale?" + new URLSearchParams({ category: category.slug }) + "#wholesale-assortment"
    : "/catalog/" + (category.parent ? encodeURIComponent(category.parent.slug) + "/" : "") + encodeURIComponent(category.slug);
}

export function catalogHref(pathname: string, query: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value && key !== "page") params.set(key, value);
  return pathname + (params.size ? "?" + params : "");
}

export function filterPrice(value: string | null | undefined, fallback: number) {
  const number = Number(value);
  return value?.trim() && Number.isFinite(number) && number >= 0 ? number : fallback;
}

// Применение и сброс параметров сохраняют поиск, подборку, сортировку и метки перехода.
export function catalogFilterParams(current: { toString(): string }, filters?: {
  priceFrom: number; priceTo: number; minPrice: number; maxPrice: number;
  brands: string[]; types: string[]; colors: string[];
}) {
  const params = new URLSearchParams(current.toString());
  for (const key of ["priceFrom", "priceTo", "brands", "types", "colors", "page"]) params.delete(key);
  if (filters) {
    if (Number.isFinite(filters.priceFrom) && filters.priceFrom > filters.minPrice) params.set("priceFrom", String(filters.priceFrom));
    if (Number.isFinite(filters.priceTo) && filters.priceTo >= 0 && filters.priceTo < filters.maxPrice) params.set("priceTo", String(filters.priceTo));
    for (const key of ["brands", "types", "colors"] as const) if (filters[key].length) params.set(key, filters[key].join(","));
  }
  return params;
}
