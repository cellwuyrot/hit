import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { prisma } from "../src/lib/prisma";
import { getDb } from "../src/lib/db";
import { daysToExpiry, packTotal, saleStock, withSaleStock } from "../src/lib/product-rules";
import { saleWhere } from "../src/lib/availability";
import { createCheckoutOrder, quoteCheckout } from "../src/lib/checkout";
import { signToken } from "../src/lib/auth";
import { GET as productsGET } from "../src/app/api/products/route";
import { GET as recommendGET } from "../src/app/api/products/recommend/route";
import { GET as searchGET } from "../src/app/api/search/route";
import { POST as quickPOST } from "../src/app/api/quick-order/route";
import { POST as cartPOST, PUT as cartPUT } from "../src/app/api/user/cart/route";
import { POST as repeatPOST } from "../src/app/api/user/orders/[id]/repeat/route";
import { generateFeed } from "../src/lib/product-feeds";
import { addCartItem, readGuestCart } from "../src/lib/guest-cart";

let categoryId: string;
let userId: string;
let token: string;
const customer = { name: "Покупатель", phone: "+7 999 123 45 67", address: "Москва, Тестовая улица, дом 1" };
const request = (body: unknown, auth = "", method = "POST") => new NextRequest("http://localhost/api/test", {
  method, headers: { "Content-Type": "application/json", ...(auth ? { Authorization: "Bearer " + auth } : {}) }, body: JSON.stringify(body),
});
let seq = 0;
const product = (data: Record<string, unknown> = {}) => prisma.product.create({ data: {
  name: "AVAIL product", slug: "avail-" + ++seq, price: 19.95, packSize: 3, inStock: 100,
  categoryId, ...data,
} });
before(async () => {
  categoryId = (await prisma.category.create({ data: { name: "Availability", slug: "availability" } })).id;
  userId = (await prisma.user.create({ data: { email: "availability@example.test", password: "test" } })).id;
  token = signToken({ id: userId, role: "user" });
});
after(async () => { getDb().close(); await prisma.$disconnect(); });

test("Срок действует до конца дня по Москве; календарные ошибки блокируются", () => {
  assert.equal(daysToExpiry("до 31.12.2026", Date.parse("2026-12-31T20:59:59Z")), 0);
  assert.equal(daysToExpiry("31.12.2026", Date.parse("2026-12-31T21:00:00Z")), -1);
  assert.equal(daysToExpiry("2028-02-29", Date.parse("2028-02-28T21:00:00Z")), 0);
  for (const value of ["31.02.2026", "29.02.2027", "срок неизвестен"]) assert.ok(Number.isNaN(daysToExpiry(value)));
  assert.equal(daysToExpiry(""), null);
  assert.equal(saleStock({ price: 10, inStock: 5, expirationDate: "" }), 5);
  assert.equal(saleStock({ price: Infinity, inStock: 5, expirationDate: "" }), 0);
  assert.equal(withSaleStock({ price: 10, inStock: 5, expirationDate: "01.01.2000" }).inStock, 0);
});

test("Истёкшие и ошибочные даты одинаково блокируют API, добавление, быстрый заказ и checkout", async () => {
  for (const expirationDate of ["01.01.2000", "31.02.2026"]) {
    const p = await product({ expirationDate });
    const rows = [{ productId: p.id, quantity: 1 }];
    const quote = await quoteCheckout(null, rows, undefined, true);
    assert.equal(quote.items[0].unavailable, true);
    assert.equal(quote.items[0].product.inStock, 0);
    assert.ok(quote.items[0].unavailableReason);
    assert.equal(quote.total, 0);
    await assert.rejects(() => createCheckoutOrder(null, { ...customer, items: rows }), /Недостаточно/);
    assert.equal((await cartPOST(request({ productId: p.id, quantity: 1 }, token))).status, 409);
    assert.equal((await quickPOST(request({ ...customer, productId: p.id, quantity: 1 }))).status, 409);
    const response = await productsGET(new NextRequest("http://localhost/api/products?id=" + p.id));
    assert.equal((await response.json()).inStock, 0);
    assert.equal(await prisma.quickOrder.count({ where: { productId: p.id } }), 0);
    assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).inStock, 100);
  }
});

test("Старая корзина видна, но оформление блокируется без потери доступных позиций", async () => {
  const p = await product();
  const expired = await product({ expirationDate: "до 01.01.2000" });
  await prisma.cartItem.createMany({ data: [p, expired].map(row => ({ userId, productId: row.id, quantity: 1 })) });
  const quote = await quoteCheckout(userId, [], undefined, true);
  assert.equal(quote.items.length, 2);
  assert.equal(quote.total, p.price);
  await assert.rejects(() => createCheckoutOrder(userId, customer), /Недостаточно/);
  assert.equal(await prisma.cartItem.count({ where: { userId } }), 2);
  await prisma.cartItem.deleteMany({ where: { userId } });
});

test("Штуки и упаковки расходуют общий остаток; две упаковки стоят как две цены одной", async () => {
  const p = await product({ inStock: 7 });
  assert.equal(packTotal(19.95, 6, 3), 108);
  assert.equal((await quoteCheckout(null, [{ productId: p.id, quantity: 6, isPack: true }])).total, 108);
  assert.equal((await cartPOST(request({ productId: p.id, quantity: 6, isPack: true }, token))).status, 200);
  assert.equal((await cartPOST(request({ productId: p.id, quantity: 2 }, token))).status, 409);
  assert.equal((await cartPUT(request({ productId: p.id, quantity: 4, isPack: true }, token, "PUT"))).status, 400);
  const order = await createCheckoutOrder(null, { ...customer, items: [{ productId: p.id, quantity: 6, isPack: true }] });
  assert.equal(order.total, 108);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).inStock, 1);
  await prisma.cartItem.deleteMany({ where: { userId } });
});

test("Рекомендации исключают заблокированные даты до подсчёта; поиск показывает недоступность", async () => {
  const available = await prisma.product.findMany({ where: await saleWhere() });
  assert.ok(available.length);
  assert.ok(available.every(p => saleStock(p) > 0));
  const rec = await recommendGET(new NextRequest("http://localhost/api/products/recommend?limit=8"));
  assert.ok((await rec.json()).every((p: { expirationDate: string; inStock: number; price: number }) => saleStock(p) > 0));
  const search = await searchGET(new NextRequest("http://localhost/api/search?q=AVAIL"));
  assert.ok((await search.json()).filter((p: { expirationDate: string }) => p.expirationDate).every((p: { inStock: number }) => p.inStock === 0));
});

test("Повтор заказа учитывает сумму позиций и упаковки, уже лежащие в корзине", async () => {
  const p = await product({ inStock: 7 });
  const order = await prisma.order.create({ data: { userId, total: 100, items: { create: [
    { productId: p.id, quantity: 2, price: p.price }, { productId: p.id, quantity: 3, price: p.price },
  ] } } });
  await prisma.cartItem.create({ data: { userId, productId: p.id, quantity: 3, isPack: true } });
  const response = await repeatPOST(request({}, token), { params: Promise.resolve({ id: order.id }) });
  assert.deepEqual(await response.json(), { ok: true, added: 0, skipped: 1 });
  await prisma.cartItem.deleteMany({ where: { userId } });
  await repeatPOST(request({}, token), { params: Promise.resolve({ id: order.id }) });
  await repeatPOST(request({}, token), { params: Promise.resolve({ id: order.id }) });
  assert.equal((await prisma.cartItem.findFirstOrThrow({ where: { userId } })).quantity, 5);
  await prisma.cartItem.deleteMany({ where: { userId } });
});

test("Оба фида применяют те же ограничения и сохраняют ID доступного товара", async () => {
  const p = await product({ image: "https://example.test/product.jpg", barcode: "4006381333931" });
  const blocked = await product({ image: "https://example.test/product.jpg", expirationDate: "01.01.2000" });
  const noPhoto = await product();
  for (const channel of ["yandex", "merchant"] as const) {
    const feed = await generateFeed(channel, { inspectImage: async url => ({ url, ok: true, message: "fixture", width: 600, height: 600 }) });
    assert.ok(feed.xml.includes(p.id));
    assert.ok(!feed.xml.includes(blocked.id));
    assert.ok(!feed.xml.includes(noPhoto.id));
    assert.ok(!feed.xml.includes("identifier_exists"));
  }
});

test("Параллельные добавления в гостевую корзину сохраняют обе позиции после серверной проверки", async t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } });
  Object.defineProperty(globalThis, "window", { configurable: true, value: { dispatchEvent: () => true } });
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    await new Promise(resolve => setTimeout(resolve, 5));
    const { items } = JSON.parse(String(init.body));
    return Response.json({ items: items.map((item: object) => ({ ...item, unavailable: false })) });
  });
  try {
    await Promise.all([addCartItem("first"), addCartItem("second")]);
    assert.deepEqual(readGuestCart().map(item => item.productId), ["first", "second"]);
  } finally {
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else Reflect.deleteProperty(globalThis, "localStorage");
    if (windowDescriptor) Object.defineProperty(globalThis, "window", windowDescriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
