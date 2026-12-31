import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { prisma } from "../src/lib/prisma";
import { getDb } from "../src/lib/db";
import { packWhere } from "../src/lib/availability";
import { hasSalePack, packTotal } from "../src/lib/product-rules";
import { catalogFilterParams, filterPrice, singleSearchParams } from "../src/lib/storefront-navigation";
import { catalogSearchWhere } from "../src/lib/catalog-search";
import { readDeliveryTerms } from "../src/lib/delivery";
import { DEFAULT_DELIVERY_TERMS } from "../src/lib/order-options";
import { GET as searchGET } from "../src/app/api/search/route";
import { GET as recommendGET } from "../src/app/api/products/recommend/route";

let categoryId = "";
let packId = "";
let pieceId = "";
before(async () => {
  categoryId = (await prisma.category.create({ data: { slug: "nav-tests", name: "Навигация" } })).id;
  const base = { categoryId, price: 19.95, inStock: 9, packSize: 3 };
  packId = (await prisma.product.create({ data: { ...base, name: "NAVTEST pack", slug: "nav-pack" } })).id;
  pieceId = (await prisma.product.create({ data: { ...base, name: "NAVTEST piece", slug: "nav-piece", packSize: 1 } })).id;
  for (const [slug, data] of [
    ["incomplete", { inStock: 2 }], ["expired", { expirationDate: "01.01.2000" }],
    ["unknown-date", { expirationDate: "неизвестно" }], ["no-price", { price: 0 }], ["rounds-zero", { price: 0.01 }],
  ] as const) await prisma.product.create({ data: { ...base, ...data, name: "NAVTEST " + slug, slug } });
});
after(async () => { getDb().close(); await prisma.$disconnect(); });

test("Применение фильтров сохраняет поиск, подборку, сортировку и UTM; сбрасывает страницу", () => {
  const original = new URLSearchParams("search=Haribo&collection=sale&sort=price_desc&page=4&utm_source=test&brands=Old&priceTo=500");
  const filtered = catalogFilterParams(original, { minPrice: 0, maxPrice: 10000, priceFrom: 10, priceTo: 25,
    brands: ["New"], types: [], colors: [] });
  assert.equal(filtered.get("search"), "Haribo"); assert.equal(filtered.get("collection"), "sale");
  assert.equal(filtered.get("sort"), "price_desc"); assert.equal(filtered.get("utm_source"), "test");
  assert.equal(filtered.get("brands"), "New"); assert.equal(filtered.get("priceTo"), "25");
  assert.equal(filtered.has("page"), false); assert.equal(original.get("page"), "4");
  const reset = catalogFilterParams(filtered);
  assert.equal(reset.get("search"), "Haribo"); assert.equal(reset.get("collection"), "sale");
  assert.equal(reset.get("sort"), "price_desc"); assert.equal(reset.get("utm_source"), "test");
  for (const key of ["brands", "priceFrom", "priceTo", "types", "colors"]) assert.equal(reset.has(key), false);
});

test("Нулевой предел цены допустим; повторяющиеся параметры читаются безопасно", () => {
  assert.equal(filterPrice("0", 10000), 0);
  for (const value of ["", " ", "-1", "NaN", "Infinity", "wrong"]) assert.equal(filterPrice(value, 100), 100);
  assert.deepEqual(singleSearchParams({ search: ["NAVTEST", "ignored"], brands: ["A", "B"], sort: "name" }),
    { search: "NAVTEST", brands: "A", sort: "name" });
});

test("Оптовый отбор исключает неполную упаковку, просрочку и нулевую цену после округления", async () => {
  const rows = await prisma.product.findMany({ where: await packWhere() });
  assert.deepEqual(rows.map(row => row.id), [packId]);
  assert.equal(packTotal(rows[0].price, 3), 54); assert.equal(packTotal(rows[0].price, 6, 3), 108);
  assert.equal(hasSalePack({ price: 10, inStock: 10, packSize: 2.5, expirationDate: "" }), false);
  assert.equal(hasSalePack({ price: Number.MAX_VALUE, inStock: 10, packSize: 3, expirationDate: "" }), false);
});

test("Подсказки сохраняют розничные результаты и ограничивают опт полными упаковками", async () => {
  const retail = await (await searchGET(new NextRequest("http://localhost/api/search?q=NAVTEST"))).json();
  assert.ok(retail.some((row: { id: string }) => row.id === pieceId));
  const wholesale = await (await searchGET(new NextRequest("http://localhost/api/search?q=NAVTEST&mode=wholesale"))).json();
  assert.deepEqual(wholesale.map((row: { id: string }) => row.id), [packId]);
  assert.equal(wholesale[0].packSize, 3); assert.equal(wholesale[0].price, 19.95);
});

test("FTS отбирает оптовые товары до лимита десяти подсказок, даже после 205 розничных результатов", async () => {
  await prisma.product.createMany({ data: Array.from({ length: 205 }, (_, index) => ({
    id: "nav-fts-" + index, name: "NAVFTS", slug: "nav-fts-" + index, categoryId, price: 100, inStock: 10, packSize: 1,
  })) });
  await prisma.product.update({ where: { id: packId }, data: { name: "NAVFTS pack" } });
  const wholesale = await (await searchGET(new NextRequest("http://localhost/api/search?q=NAVFTS&mode=wholesale"))).json();
  assert.deepEqual(wholesale.map((row: { id: string }) => row.id), [packId]);
});

test("При недоступном FTS запасной поиск также сохраняет ограничение оптового отдела", async () => {
  const db = getDb();
  db.exec("ALTER TABLE product_fts RENAME TO nav_test_unavailable_fts");
  try {
    const wholesale = await (await searchGET(new NextRequest("http://localhost/api/search?q=NAVFTS&mode=wholesale"))).json();
    assert.deepEqual(wholesale.map((row: { id: string }) => row.id), [packId]);
  } finally { db.exec("ALTER TABLE nav_test_unavailable_fts RENAME TO product_fts"); }
});

test("Поиск каталога не обрезает совпадения после 200 товаров и сочетается с категорией", async () => {
  const search = await catalogSearchWhere("NAVFTS");
  assert.equal(await prisma.product.count({ where: { AND: [search], categoryId } }), 206);
  assert.equal(await prisma.product.count({ where: { AND: [search], categoryId: "absent" } }), 0);
});

test("Рекомендации опта не возвращают розницу даже при пустой целевой категории", async () => {
  for (const path of ["?mode=wholesale&limit=8", "?mode=wholesale&recommend=targeted&categories=absent&limit=8"]) {
    const response = await recommendGET(new NextRequest("http://localhost/api/products/recommend" + path));
    const rows = await response.json();
    assert.deepEqual(rows.map((row: { id: string }) => row.id), [packId]);
  }
  const empty = await recommendGET(new NextRequest("http://localhost/api/products/recommend?mode=wholesale&exclude=" + packId));
  assert.equal(await empty.json(), null);
});

test("Текст доставки использует общую настройку и единый запасной текст", async () => {
  assert.equal(await readDeliveryTerms(), DEFAULT_DELIVERY_TERMS);
  await prisma.sitePage.create({ data: { slug: "delivery_terms", title: "Доставка", content: "  Тариф по адресу заказа  " } });
  assert.equal(await readDeliveryTerms(), "Тариф по адресу заказа");
  await prisma.sitePage.update({ where: { slug: "delivery_terms" }, data: { content: "  " } });
  assert.equal(await readDeliveryTerms(), DEFAULT_DELIVERY_TERMS);
});
