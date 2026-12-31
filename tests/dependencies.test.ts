import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Socket } from "node:net";
import { XLSX } from "../src/lib/spreadsheet";
import nodemailer from "nodemailer";
import { simpleParser } from "mailparser";
import { prisma } from "../src/lib/prisma";
import { signToken } from "../src/lib/auth";
import { PUT as uploadProducts } from "../src/app/api/admin/import/route";
import { PUT as uploadReviews } from "../src/app/api/admin/reviews/import/route";
import { POST as exportProducts } from "../src/app/api/admin/export/route";

const authorization = `Bearer ${signToken({ id: "dependency-admin", role: "admin" })}`;
let productId: string;
before(async () => {
  const category = await prisma.category.create({ data: { name: "Проверка зависимостей", slug: "dependency-check" } });
  const product = await prisma.product.create({ data: {
    name: "Шоколад & конфеты", slug: "dependency-product", categoryId: category.id,
    price: 125.5, inStock: 12, barcode: "00012345678905", code: "00042",
  } });
  productId = product.id;
});
after(async () => { await prisma.$disconnect(); });

function spreadsheet(rows: unknown[][], bookType: "xlsx" | "biff8" = "xlsx") {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "Лист 1");
  return XLSX.write(book, { type: "buffer", bookType }) as Buffer;
}
function upload(buffer: Buffer, filename: string) {
  const body = new FormData();
  body.set("file", new File([new Uint8Array(buffer)], filename));
  return new Request("http://localhost/api/admin/import", { method: "PUT", headers: { authorization }, body });
}

test("SheetJS: импорт XLSX и старого XLS сохраняет кириллицу, цены и ведущие нули", async () => {
  for (const [format, extension] of [["xlsx", "xlsx"], ["biff8", "xls"]] as const) {
    const response = await uploadProducts(upload(spreadsheet([
      ["Название", "Цена", "Штрихкод", "Артикул"],
      ["Шоколад & конфеты", 125.5, "00012345678905", "00042"],
    ], format), `products.${extension}`));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.autoMap["Название"], "name");
    assert.equal(data.rows[0]["Название"], "Шоколад & конфеты");
    assert.equal(data.rows[0]["Цена"], "125.5");
    assert.equal(data.rows[0]["Штрихкод"], "00012345678905");
    assert.equal(data.rows[0]["Артикул"], "00042");
  }
});

test("SheetJS: CSV Windows-1251 сохраняет кириллицу и сопоставление колонок", async () => {
  const text = "Название,Цена\nШоколад,125.5\n";
  const buffer = Buffer.from(Array.from(text, char => {
    const code = char.charCodeAt(0);
    return code >= 0x410 && code <= 0x44f ? code - 0x410 + 0xc0 : code;
  }));
  const response = await uploadProducts(upload(buffer, "windows-1251.csv"));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.autoMap["Название"], "name");
  assert.equal(data.rows[0]["Название"], "Шоколад");
  assert.equal(data.rows[0]["Цена"], "125.5");
});

test("SheetJS: выгрузка товаров читается обратно с числами и текстовым GTIN", async () => {
  const response = await exportProducts(new Request("http://localhost/api/admin/export", {
    method: "POST", headers: { authorization, "Content-Type": "application/json" },
    body: JSON.stringify({ ids: [productId] }),
  }));
  assert.equal(response.status, 200);
  const book = XLSX.read(Buffer.from(await response.arrayBuffer()), { type: "buffer" });
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]["Название"], "Шоколад & конфеты");
  assert.equal(rows[0]["Цена"], 125.5);
  assert.equal(rows[0]["Штрихкод"], "00012345678905");
  assert.equal(rows[0]["Код/Артикул"], "00042");
});

test("SheetJS: таблица отзывов сохраняет русские заголовки и текст", async () => {
  const response = await uploadReviews(upload(spreadsheet([
    ["Товар", "Отзыв", "Имя", "Оценка"],
    ["00042", "Всё понравилось", "Андрей", 5],
  ]), "reviews.xlsx"));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.autoMap["Отзыв"], "text");
  assert.equal(data.rows[0]["Имя"], "Андрей");
  assert.equal(data.rows[0]["Товар"], "00042");
});

test("Nodemailer и Mailparser: MIME с кириллицей, ответом и вложением читается без потерь", async () => {
  const attachment = Buffer.from("Название;Цена\nШоколад;125,50\n");
  const result = await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail({
    from: { name: "ТОПХИТ", address: "shop@example.test" }, to: "buyer@example.test",
    subject: "Ответ на заказ", text: "Здравствуйте, Андрей!", inReplyTo: "<original@example.test>",
    references: "<original@example.test>", attachments: [{ filename: "Товары.csv", content: attachment }],
  });
  assert.ok(Buffer.isBuffer(result.message));
  const message = await simpleParser(result.message);
  assert.equal(message.subject, "Ответ на заказ");
  assert.match(message.text!, /Здравствуйте, Андрей!/);
  assert.equal(message.inReplyTo, "<original@example.test>");
  assert.equal(message.attachments[0].filename, "Товары.csv");
  assert.deepEqual(message.attachments[0].content, attachment);
  assert.equal(message.from!.value[0].address, "shop@example.test");
});

test("Почта магазина: код, заказ и статус доходят до локального SMTP с правильными получателями", { timeout: 20_000 }, async () => {
  const received: string[] = [];
  const sockets = new Set<Socket>();
  const server = createServer(socket => {
    sockets.add(socket); socket.on("close", () => sockets.delete(socket));
    socket.setEncoding("utf8");
    let pending = "", dataMode = false, message = "";
    socket.write("220 localhost test SMTP\r\n");
    socket.on("data", chunk => {
      pending += chunk;
      let end: number;
      while ((end = pending.indexOf("\r\n")) >= 0) {
        const line = pending.slice(0, end); pending = pending.slice(end + 2);
        if (dataMode) {
          if (line === ".") { received.push(message); message = ""; dataMode = false; socket.write("250 queued\r\n"); }
          else message += line.replace(/^\.\./, ".") + "\r\n";
        } else if (/^EHLO|^HELO/.test(line)) socket.write("250 localhost\r\n");
        else if (line === "DATA") { dataMode = true; socket.write("354 send message\r\n"); }
        else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write("250 ok\r\n");
      }
    });
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const settings = { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(address.port), SMTP_SECURE: "false", SMTP_USER: "", SMTP_PASS: "", SMTP_FROM: "ТОПХИТ <shop@example.test>", ADMIN_EMAIL: "admin@example.test,second@example.test" };
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  try {
    const mail = await import("../src/lib/email");
    const order = { id: "dependency-order", name: "Андрей <покупатель>", phone: "+7 999 123-45-67", address: "Москва", comment: "Тест", total: 251, items: [{ quantity: 2, price: 125.5, product: { name: "Шоколад & конфеты" } }], createdAt: new Date("2026-12-31T10:00:00Z") };
    await mail.sendVerificationCode("buyer@example.test", "123456");
    await mail.sendOrderNotificationToAdmin(order, "buyer@example.test");
    await mail.sendOrderConfirmationToClient("buyer@example.test", order);
    await mail.sendOrderStatusUpdate("buyer@example.test", order.id, "shipped", "123456789");
    assert.equal(received.length, 4);
    const parsed = await Promise.all(received.map(raw => simpleParser(raw)));
    assert.match(parsed[0].subject!, /123456/);
    assert.match(String(parsed[1].html), /Андрей &lt;покупатель&gt;/);
    const recipients = parsed.map(message => (Array.isArray(message.to) ? message.to.flatMap(to => to.value) : message.to!.value).map(value => value.address));
    assert.deepEqual(recipients, [["buyer@example.test"], ["admin@example.test", "second@example.test"], ["buyer@example.test"], ["buyer@example.test"]]);
    assert.match(String(parsed[2].html), /Шоколад &amp; конфеты/);
    assert.match(String(parsed[3].html), /123456789/);
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    for (const socket of sockets) socket.destroy();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
