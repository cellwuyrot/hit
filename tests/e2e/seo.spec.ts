import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";

test.beforeAll(() => {
  const result = spawnSync("npx", ["tsx", "tests/e2e/seo.seed.ts"], { env: process.env, encoding: "utf8", shell: process.platform === "win32" });
  expect(result.status, result.stderr).toBe(0);
});

test("Пагинация каталога и категории имеет собственный canonical и обычные ссылки", async ({ page }) => {
  for (const pathname of ["/catalog", "/catalog/seo-stage4/seo-pages"]) {
    await page.goto(pathname + "?page=2&utm_source=stage4");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://tophitt.ru" + pathname + "?page=2");
    await expect(page).toHaveTitle(/страница 2/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
    const nav = page.getByRole("navigation", { name: "Страницы каталога" });
    await expect(nav.locator('[aria-current="page"]')).toHaveText("2");
    await expect(nav.getByRole("link", { name: "Следующая страница" })).toHaveAttribute("rel", "next");
    await nav.getByRole("link", { name: "Предыдущая страница" }).click();
    await expect(page).not.toHaveURL(/page=/);
    await expect(page).toHaveURL(/utm_source=stage4/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://tophitt.ru" + pathname);
  }
});

test("Короткая категория возвращает 308 с сохранением параметров и проверкой родителя", async ({ request }) => {
  const response = await request.get("/catalog/seo-pages?page=2&search=SEOStage4&search=ignored&utm_source=stage4", { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  const location = new URL(response.headers().location, "http://localhost");
  expect(location.pathname).toBe("/catalog/seo-stage4/seo-pages");
  expect(location.searchParams.getAll("search")).toEqual(["SEOStage4", "ignored"]);
  expect(location.searchParams.get("page")).toBe("2"); expect(location.searchParams.get("utm_source")).toBe("stage4");
  const wrongParent = await request.get("/catalog/wrong-parent/seo-pages");
  expect(wrongParent.status()).toBe(404);
});

test("Нормализованный адрес товара перенаправляется постоянно, знак процента не вызывает 500", async ({ request }) => {
  const alias = await request.get("/product/SEO-browser-0?mode=wholesale", { maxRedirects: 0 });
  expect(alias.status()).toBe(308);
  expect(alias.headers().location).toBe("/product/seo-browser-0?mode=wholesale");
  expect((await request.get("/product/missing%25product")).status()).toBe(404);
});

test("Поиск, фильтры и сортировки закрыты от индексации, переходы сохраняют параметры", async ({ page }) => {
  await page.goto("/catalog/seo-stage4/seo-pages?search=SEOStage4&sort=price_asc&priceTo=100&page=2&utm_source=stage4");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
  const canonical = new URL(await page.locator('link[rel="canonical"]').getAttribute("href") || "");
  expect(canonical.searchParams.get("page")).toBe("2"); expect(canonical.searchParams.get("priceTo")).toBe("100");
  expect(canonical.searchParams.has("utm_source")).toBe(false);
  await page.getByRole("navigation", { name: "Страницы каталога" }).getByRole("link", { name: "Следующая страница" }).click();
  await expect(page.locator("article")).toHaveCount(3);
  expect(new URL(page.url()).searchParams.get("search")).toBe("SEOStage4");
});

test("Ошибочные и вышедшие за границы страницы дают 404, пустая первая выдача остаётся доступна", async ({ request }) => {
  for (const pathname of ["/catalog", "/catalog/seo-stage4/seo-pages", "/wholesale"]) {
    for (const value of ["0", "-1", "2foo", "1.5", "99999999999999999999", "9999999"]) {
      const response = await request.get(pathname + "?page=" + value);
      expect(response.status(), pathname + " page=" + value).toBe(404);
      expect(await response.text()).toContain('name="robots" content="noindex"');
    }
  }
  expect((await request.get("/catalog/seo-stage4/seo-pages?page=4")).status()).toBe(404);
  expect((await request.get("/catalog/seo-stage4/seo-pages?priceTo=0")).status()).toBe(200);
});

test("Разметка карточек выбирает GTIN 8/12/13/14 и исключает ошибочные идентификаторы", async ({ page }) => {
  const barcodes = ["96385074", "036000291452", "4006381333931", "04006381333931", "04936509", ""];
  for (let index = 0; index < barcodes.length; index++) {
    await page.goto("/product/seo-gtin-" + index + (index === 0 ? "?mode=wholesale" : ""));
    const schema = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes => nodes.map(node => JSON.parse(node.textContent || "{}")).find(item => item["@type"] === "Product"));
    const keys = Object.keys(schema).filter(key => key.startsWith("gtin"));
    if (index < 4) {
      expect(keys).toEqual(["gtin" + barcodes[index].length]);
      expect(schema[keys[0]]).toBe(barcodes[index]); expect(schema.brand.name).toBe("Настоящий бренд");
    } else { expect(keys).toEqual([]); expect(schema.brand).toBeUndefined(); }
    expect(schema.offers.price).toBe(100); expect(schema.mpn).toBeUndefined();
    expect(schema.offers.availability).toBe(index === 3 ? "https://schema.org/OutOfStock" : "https://schema.org/InStock");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://tophitt.ru/product/seo-gtin-" + index);
  }
  await page.goto("/catalog/seo-stage4/seo-identifiers");
  const products = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes => nodes.map(node => JSON.parse(node.textContent || "{}")).find(item => item["@type"] === "CollectionPage").mainEntity.itemListElement.map((entry: { item: unknown }) => entry.item));
  const invalid = products.find((product: { url: string }) => product.url.endsWith("/seo-gtin-4"));
  expect(invalid.brand).toBeUndefined(); expect(invalid.gtin13).toBeUndefined();
});

test("Sitemap содержит полные непустые разделы, robots разрешает увидеть noindex опта", async ({ request, page }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200); const xml = await response.text();
  expect(xml).toContain("https://tophitt.ru/catalog/seo-stage4/seo-pages</loc>");
  expect(xml).toContain("https://tophitt.ru/catalog/seo-stage4</loc>");
  expect(xml).not.toContain("/catalog/seo-pages</loc>"); expect(xml).not.toContain("/seo-empty</loc>");
  expect(xml).toContain("/product/seo-gtin-3</loc>");
  await page.goto("/catalog/seo-stage4/seo-empty");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).not.toContain("Disallow: /wholesale?");
  await page.goto("/wholesale?search=SEOStage4&page=2");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://tophitt.ru/wholesale?search=SEOStage4&page=2");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
});
