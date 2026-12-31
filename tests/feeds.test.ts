import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import dns from "node:dns/promises";
import https from "node:https";
import Database from "better-sqlite3";
import { readdirSync, readFileSync } from "node:fs";
import { XMLParser } from "fast-xml-parser";
import { prisma } from "../src/lib/prisma";
import { createFeedImageInspector, isPublicImageAddress, readPublicFeedImage } from "../src/lib/feed-images";
import { feedResponse, generateFeed } from "../src/lib/product-feeds";
import { validateFeedXml } from "../src/lib/feed-xml";
import { saveFeed } from "../scripts/save-product-feed";
import { GET as reportGET } from "../src/app/api/admin/feeds/route";
import { signToken } from "../src/lib/auth";

let root: string;
let categoryId: string;
let good: Buffer;
let inspect: ReturnType<typeof createFeedImageInspector>;
let seq = 0;
const product = (data: Record<string, unknown> = {}) => prisma.product.create({ data: {
  name: "Фото & товар <600>", slug: "feed-" + ++seq, image: "/fixtures/good.png", price: 19.95, oldPrice: 25,
  inStock: 10, categoryId, brand: "Производитель", barcode: "4006381333931", ...data,
} });
const generate = (channel: "yandex" | "merchant") => generateFeed(channel, { inspectImage: inspect });

before(async () => {
  root = await mkdtemp(path.join(path.dirname(process.env.DATABASE_URL!.replace(/^file:/, "")), "images-"));
  await mkdir(path.join(root, "fixtures"));
  good = await sharp({ create: { width: 600, height: 650, channels: 3, background: "#2874b6" } }).png().toBuffer();
  await writeFile(path.join(root, "fixtures", "good.png"), good);
  await sharp({ create: { width: 100, height: 120, channels: 3, background: "#2874b6" } }).png().toFile(path.join(root, "fixtures", "small.png"));
  await writeFile(path.join(root, "fixtures", "html.png"), "<!doctype html><html>not an image</html>");
  await writeFile(path.join(root, "fixtures", "broken.png"), good.subarray(0, Math.floor(good.length / 2)));
  await writeFile(path.join(root, "fixtures", "wrong.jpg"), good);
  categoryId = (await prisma.category.create({ data: { name: "Категория & фото", slug: "feed-tests" } })).id;
  inspect = createFeedImageInspector({ publicDir: root });
});
after(async () => { await prisma.$disconnect(); await rm(root, { recursive: true, force: true }); });

test("Проверка локального фото декодирует файл и возвращает реальные размеры", async () => {
  const image = await inspect("https://tophitt.ru/fixtures/good.png");
  assert.equal(image.ok, true); assert.equal(image.width, 600); assert.equal(image.height, 650);
  assert.equal(image.format, "png"); assert.equal(image.bytes, good.length);
});

test("HTML, повреждённое фото, неверный тип и отсутствующий файл не проходят проверку", async () => {
  for (const [name, code] of [["html.png", "image_decode"], ["broken.png", "image_decode"], ["wrong.jpg", "image_type"], ["missing.png", "image_missing"]]) {
    const result = await inspect("https://tophitt.ru/fixtures/" + name);
    assert.equal(result.ok, false, name); assert.equal(result.code, code, name);
  }
});

test("Изменение файла сбрасывает кэш; одинаковые внешние URL проверяются один раз", async () => {
  const filename = path.join(root, "fixtures", "changing.png");
  await writeFile(filename, good);
  assert.equal((await inspect("https://tophitt.ru/fixtures/changing.png")).ok, true);
  await writeFile(filename, "broken");
  assert.equal((await inspect("https://tophitt.ru/fixtures/changing.png")).ok, false);
  let calls = 0;
  const remote = createFeedImageInspector({ readRemote: async () => { calls++; return { body: good, contentType: "image/png" }; } });
  const results = await Promise.all([remote("https://example.test/photo.png"), remote("https://example.test/photo.png")]);
  assert.ok(results.every(image => image.ok)); assert.equal(calls, 1);
});

test("Внешнее фото требует правильный HTTP Content-Type и успешное декодирование", async () => {
  const invalidType = createFeedImageInspector({ readRemote: async () => ({ body: good, contentType: "text/html" }) });
  assert.equal((await invalidType("https://example.test/test.png")).code, "image_type");
  const network = createFeedImageInspector({ readRemote: async () => { throw new Error("offline"); } });
  assert.equal((await network("https://example.test/test.png")).code, "image_network");
});

test("Внутренние IP и неподходящие схемы нельзя использовать для проверки фото", async () => {
  for (const ip of ["127.0.0.1", "10.0.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "::ffff:127.0.0.1", "fc00::1"]) assert.equal(isPublicImageAddress(ip), false, ip);
  for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) assert.equal(isPublicImageAddress(ip), true, ip);
  await assert.rejects(() => readPublicFeedImage(new URL("http://127.0.0.1/photo.png")));
  await assert.rejects(() => readPublicFeedImage(new URL("http://[::1]/photo.png")));
  for (const url of ["file:///etc/passwd", "https://user:password@example.test/photo.png", "http://example.test:8080/photo.png", "https://tophitt.ru/%2e%2e%5csecret.png"]) {
    assert.equal((await inspect(url)).ok, false, url);
  }
});

test("HTTP-проверка использует проверенный IP, отклоняет 404 и повторно проверяет адрес перенаправления", async t => {
  t.mock.method(dns, "lookup", async () => [{ address: "8.8.8.8", family: 4 }]);
  let status = 200;
  let location = "";
  let requests = 0;
  t.mock.method(https, "request", (_url: URL, options: https.RequestOptions, callback: (response: unknown) => void) => {
    requests++;
    assert.equal(options.family, 4);
    assert.ok(options.lookup);
    const request = new EventEmitter() as EventEmitter & { end: () => void; destroy: (error?: Error) => void };
    request.end = () => queueMicrotask(() => {
      const response = Object.assign(new PassThrough(), { statusCode: status, headers: { "content-type": "image/png", ...(location ? { location } : {}) } });
      callback(response);
      response.end(good);
      request.emit("close");
    });
    request.destroy = error => { if (error) request.emit("error", error); request.emit("close"); };
    return request;
  });
  assert.equal((await readPublicFeedImage(new URL("https://external.example/image.png"))).body.length, good.length);
  status = 404;
  await assert.rejects(() => readPublicFeedImage(new URL("https://external.example/image.png")), /HTTP 404/);
  status = 302; location = "http://127.0.0.1/internal";
  const before = requests;
  await assert.rejects(() => readPublicFeedImage(new URL("https://external.example/image.png")));
  assert.equal(requests, before + 1);
});

test("Порог Google исключает маленькое фото; Яндекс сохраняет его; ID и цены не меняются", async () => {
  const p = await product({ image: "/fixtures/small.png" });
  const yandex = await generate("yandex");
  const merchant = await generate("merchant");
  assert.equal(yandex.report.products.find(row => row.id === p.id)!.included, true);
  const excluded = merchant.report.products.find(row => row.id === p.id)!;
  assert.equal(excluded.included, false); assert.ok(excluded.reasons.some(reason => reason.code === "image_too_small"));
  const parsed = new XMLParser({ ignoreAttributes: false, parseTagValue: false, isArray: name => name === "offer" }).parse(yandex.xml);
  const offer = parsed.yml_catalog.shop.offers.offer.find((row: Record<string, string>) => row["@_id"] === p.id);
  assert.equal(offer.price, "19.95"); assert.equal(offer.oldprice, "25"); assert.equal(offer.name, p.name);
});

test("Подходящее дополнительное фото становится основным; GTIN и бренд не подменяются", async () => {
  const p = await product({ image: "/fixtures/html.png", image2: "/fixtures/good.png", brand: "Без бренда", barcode: "12345678" });
  const result = await generate("merchant");
  const row = result.report.products.find(row => row.id === p.id)!;
  assert.equal(row.included, true);
  assert.ok(row.warnings.some(warning => warning.code === "invalid_gtin"));
  assert.ok(row.warnings.some(warning => warning.code === "missing_brand"));
  assert.ok(row.warnings.some(warning => warning.code === "image_decode"));
  const doc = new XMLParser({ parseTagValue: false, isArray: name => name === "item" }).parse(result.xml);
  const item = doc.rss.channel.item.find((entry: Record<string, string>) => entry["g:id"] === p.id);
  assert.equal(item["g:image_link"], "https://tophitt.ru/fixtures/good.png");
  assert.equal(item["g:gtin"], undefined); assert.equal(item["g:brand"], undefined);
  assert.equal(item["g:identifier_exists"], undefined);
});

test("Каждый исключённый товар имеет причины; склад и сроки тоже включены в полный отчёт", async () => {
  const p = await product({ inStock: 0, expirationDate: "01.01.2000", image: "" });
  const result = await generate("merchant");
  const row = result.report.products.find(row => row.id === p.id)!;
  assert.deepEqual(row.reasons.map(reason => reason.code).sort(), ["expired", "missing_image", "no_stock"]);
  assert.equal(result.report.total, await prisma.product.count());
  assert.equal(result.report.included + result.report.excluded, result.report.total);
  assert.ok(result.report.products.filter(row => !row.included).every(row => row.reasons.length));
});

test("XML-проверка отклоняет повреждение, дубли ID, чужую категорию, DTD и старую дату", async () => {
  const p = await product();
  const result = await generate("yandex");
  const ids = result.report.products.filter(row => row.included).map(row => row.id);
  assert.equal(validateFeedXml(result.xml, "yandex", ids).count, result.count);
  const mutations = [
    result.xml.replace("</offers>", "</broken>"),
    result.xml.replace("</offers>", result.xml.match(/<offer\s[\s\S]*?<\/offer>/)![0] + "</offers>"),
    result.xml.replace(/<categoryId>\d+<\/categoryId>/, "<categoryId>999999999999999999</categoryId>"),
    result.xml.replace(/date="[^"]+"/, 'date="2000-01-01T00:00:00Z"'),
    result.xml.replace("<yml_catalog", '<!DOCTYPE x [<!ENTITY x SYSTEM "file:///secret">]><yml_catalog'),
  ];
  for (const xml of mutations) assert.throws(() => validateFeedXml(xml, "yandex", ids));
  assert.throws(() => validateFeedXml(result.xml, "merchant"));
  assert.throws(() => validateFeedXml(result.xml, "yandex", [p.id]));
});

test("Атомарное сохранение: ошибочный XML не заменяет старый файл, успешный имеет приватный отчёт", async () => {
  const directory = path.join(root, "output");
  const reportDirectory = path.join(root, "private");
  await mkdir(directory);
  const target = path.join(directory, "merchant-feed.xml");
  await writeFile(target, "previous");
  const result = await generate("merchant");
  await assert.rejects(() => saveFeed("merchant", { directory, reportDirectory, generate: async () => ({ ...result, xml: "<broken>" }) }));
  assert.equal(await readFile(target, "utf8"), "previous");
  const saved = await saveFeed("merchant", { directory, reportDirectory, generate: async () => result });
  assert.equal(await readFile(target, "utf8"), result.xml);
  assert.equal(JSON.parse(await readFile(saved.reportPath, "utf8")).xmlSha256, result.report.xmlSha256);
  assert.deepEqual(await readdir(directory), ["merchant-feed.xml"]);
});

test("Серверный отчёт закрыт для гостей и покупателей", async () => {
  assert.equal((await reportGET(new Request("http://localhost/api/admin/feeds"))).status, 401);
  const token = signToken({ id: "customer", role: "user" });
  assert.equal((await reportGET(new Request("http://localhost/api/admin/feeds", { headers: { Authorization: "Bearer " + token } }))).status, 401);
});

test("Пустой каталог формирует корректные пустые фиды; сбой базы возвращает 503 без кэширования", async t => {
  const emptyPath = path.join(root, "empty.db");
  const db = new Database(emptyPath);
  try {
    for (const migration of readdirSync("prisma/migrations", { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()) {
      db.exec(readFileSync(path.join("prisma/migrations", migration, "migration.sql"), "utf8"));
    }
  } finally { db.close(); }
  for (const channel of ["yandex", "merchant"] as const) {
    const result = await generateFeed(channel, { databasePath: emptyPath, inspectImage: inspect });
    assert.equal(result.count, 0); assert.equal(result.report.total, 0);
    assert.equal(validateFeedXml(result.xml, channel, []).count, 0);
  }
  const original = process.env.DATABASE_URL;
  t.mock.method(console, "error", () => {});
  try {
    process.env.DATABASE_URL = "file:" + path.join(root, "missing.db");
    const response = await feedResponse("merchant");
    assert.equal(response.status, 503); assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Retry-After"), "300");
  } finally { process.env.DATABASE_URL = original; }
});
