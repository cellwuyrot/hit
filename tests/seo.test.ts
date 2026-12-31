import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/prisma";
import { getDb } from "../src/lib/db";
import { catalogOrder, catalogPage, listingHref, listingMetadata, listingSeo, pageExists } from "../src/lib/catalog-seo";
import { productIdentifiers, productStructuredData } from "../src/lib/product-structured-data";
import { withSaleStock } from "../src/lib/product-rules";
import { readCatalogListing } from "../src/lib/catalog-listing";
import sitemap from "../src/app/sitemap";

let rootId: string;
let categoryId: string;
before(async () => {
  rootId = (await prisma.category.create({ data: { name: "SEO root", slug: "seo-root" } })).id;
  categoryId = (await prisma.category.create({ data: { name: "SEO child", slug: "seo-child", parentId: rootId } })).id;
  await prisma.category.create({ data: { name: "Empty child", slug: "seo-empty-child", parentId: rootId } });
  const emptyRoot = await prisma.category.create({ data: { name: "Empty root", slug: "seo-empty-root" } });
  await prisma.category.create({ data: { name: "Empty tree", slug: "seo-empty-tree", parentId: emptyRoot.id } });
  const unavailable = await prisma.category.create({ data: { name: "Unavailable", slug: "seo-unavailable" } });
  await prisma.product.create({ data: { name: "SEO unavailable", slug: "seo-unavailable", categoryId: unavailable.id, price: 50, inStock: 0 } });
  await prisma.product.createMany({ data: Array.from({ length: 35 }, (_, index) => ({
    id: "seo-" + String(index).padStart(2, "0"), name: "SEOSTABLE", slug: "seo-" + index, categoryId,
    price: 100, brand: index < 20 ? "Brand A" : "Brand B", inStock: 20, createdAt: new Date("2020-01-01T00:00:00Z"),
  })) });
});
after(async () => { getDb().close(); await prisma.$disconnect(); });

test("Canonical пагинации сохраняет номер и удаляет только метки переходов", () => {
  assert.equal(listingSeo("/catalog", { page: "2", utm_source: "test" }, 2).canonical, "https://tophitt.ru/catalog?page=2");
  assert.equal(listingSeo("/catalog/a/b", { page: "1" }, 1).canonical, "https://tophitt.ru/catalog/a/b");
  const metadata = listingMetadata("/catalog", {}, 2, "Каталог", "Описание");
  assert.equal(metadata.title, "Каталог — страница 2");
  assert.deepEqual(metadata.robots, { index: true, follow: true });
  const url = new URL(listingSeo("/catalog/a/b", { search: "Товар", priceTo: "0", brands: "A", sort: "name", utm_source: "test" }, 2).canonical);
  assert.equal(url.searchParams.get("search"), "Товар"); assert.equal(url.searchParams.get("priceTo"), "0");
  assert.equal(url.searchParams.get("page"), "2"); assert.equal(url.searchParams.has("utm_source"), false);
  for (const key of ["search", "collection", "brands", "types", "colors", "priceTo", "sort", "category", "brand"]) {
    assert.equal(listingSeo("/catalog", { [key]: "test" }, 1).index, false, key);
  }
});

test("Ссылки пагинации и перенаправления сохраняют фильтры, повторения и кириллицу", () => {
  const query = { page: "2", search: ["Мармелад & сок", "ignored"], priceTo: "0", utm_source: "test" };
  const redirected = new URL(listingHref("/catalog/root/child", query), "https://tophitt.ru");
  assert.deepEqual(redirected.searchParams.getAll("search"), query.search);
  const previous = new URL(listingHref("/catalog/root/child", query, 1), redirected);
  assert.equal(previous.searchParams.has("page"), false);
  assert.equal(previous.searchParams.get("priceTo"), "0");
  assert.equal(previous.searchParams.get("utm_source"), "test");
});

test("Некорректные и чрезмерные номера страниц отклоняются до запроса SQLite", () => {
  for (const value of ["", "0", "-1", "2foo", "1.5", "1e2", " 2", "Infinity", "99999999999999999999999", "2147483647"]) assert.equal(catalogPage(value), null, value);
  assert.equal(catalogPage(undefined), 1); assert.equal(catalogPage("2"), 2);
  assert.equal(pageExists(2, 16), false); assert.equal(pageExists(2, 17), true);
  assert.equal(pageExists(1, 0), true); assert.equal(pageExists(2, 0), false);
});

test("Пагинация по равным значениям не повторяет и не теряет товары", async () => {
  for (const sort of ["popular", "name", "price_asc", "price_desc"]) {
    const pages = [];
    for (let skip = 0; skip < 35; skip += 16) pages.push(...await prisma.product.findMany({ where: { categoryId }, orderBy: catalogOrder(sort), skip, take: 16 }));
    assert.equal(pages.length, 35); assert.equal(new Set(pages.map(product => product.id)).size, 35);
    assert.equal(pages[0].id, "seo-00"); assert.equal(pages[34].id, "seo-34");
  }
});

test("Метаданные и выдача считают один отфильтрованный набор", async () => {
  const listing = await readCatalogListing(JSON.stringify({ search: "SEOSTABLE", brands: "Brand A", priceTo: "100" }), JSON.stringify([categoryId]));
  assert.equal(listing.totalCount, 20);
  assert.equal(await prisma.product.count({ where: listing.where }), 20);
  assert.equal(pageExists(2, listing.totalCount), true); assert.equal(pageExists(3, listing.totalCount), false);
  const empty = await readCatalogListing(JSON.stringify({ priceTo: "0" }), JSON.stringify([categoryId]));
  assert.equal(empty.totalCount, 0);
});

test("GTIN сохраняет ведущий ноль и выбирает поле по проверенной длине", () => {
  for (const barcode of ["96385074", "036000291452", "4006381333931", "04006381333931"]) {
    assert.deepEqual(productIdentifiers({ brand: "  Настоящий бренд  ", barcode: " " + barcode + " " }), {
      brand: { "@type": "Brand", name: "Настоящий бренд" }, ["gtin" + barcode.length]: barcode,
    });
  }
  for (const barcode of ["04936509", "00000000", "1234567", "ABC4006381333931", ""]) {
    assert.deepEqual(productIdentifiers({ brand: "Без бренда", barcode }), {});
  }
  assert.deepEqual(productIdentifiers({ brand: " ", barcode: "" }), {});
});

test("Разметка использует фактическое наличие и не выдумывает бренд, MPN и нулевое предложение", async () => {
  const product = await prisma.product.findUniqueOrThrow({ where: { slug: "seo-0" }, include: { category: true } });
  const source = { ...product, brand: "Без бренда", barcode: "04936509", code: "internal-code", expirationDate: "01.01.2000", image: "/", image2: "/uploads/good.png" };
  const schema = productStructuredData(withSaleStock(source));
  assert.equal(schema.offers?.availability, "https://schema.org/OutOfStock");
  assert.equal("brand" in schema, false); assert.equal("gtin13" in schema, false); assert.equal("mpn" in schema, false);
  assert.deepEqual(schema.image, ["https://tophitt.ru/uploads/good.png"]);
  assert.equal(schema.offers?.url, schema.url);
  assert.equal("offers" in productStructuredData({ ...source, price: 0 }), false);
});

test("Sitemap исключает пустые категории и сохраняет родителей, недоступные товары и реальные даты", async () => {
  const entries = await sitemap();
  const urls = new Set(entries.map(entry => entry.url));
  assert.equal(urls.size, entries.length);
  for (const path of ["/catalog/seo-empty-child", "/catalog/seo-root/seo-empty-child", "/catalog/seo-empty-root", "/catalog/seo-empty-root/seo-empty-tree", "/catalog/seo-child"]) assert.equal(urls.has("https://tophitt.ru" + path), false, path);
  for (const path of ["/catalog/seo-root", "/catalog/seo-root/seo-child", "/catalog/seo-unavailable", "/product/seo-unavailable", "/privacy"]) assert.equal(urls.has("https://tophitt.ru" + path), true, path);
  assert.equal(entries.find(entry => entry.url.endsWith("/catalog/seo-root"))?.lastModified, undefined);
  const product = await prisma.product.findUniqueOrThrow({ where: { slug: "seo-0" } });
  assert.equal(new Date(entries.find(entry => entry.url.endsWith("/product/seo-0"))!.lastModified!).getTime(), product.updatedAt.getTime());
  assert.equal(entries.some(entry => new URL(entry.url).search), false);
});
