import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
let token = "";
let validId = "";
let smallId = "";
test.beforeAll(async ({ request }) => {
  const login = await request.post("/api/admin/auth", { data: { username: "e2e-admin", password: "e2e-password" } });
  expect(login.ok()).toBe(true);
  token = (await login.json()).token;
  const categories = await (await request.get("/api/categories")).json();
  const categoryId = categories.find((row: { slug: string }) => row.slug === "e2e").id;
  for (const [name, image] of [["Feed E2E valid", "/delivery-partners.png"], ["Feed E2E small", "/favicon-32x32.png"]]) {
    const response = await request.post("/api/admin/products", { headers: { Authorization: "Bearer " + token },
      data: { name, image, categoryId, inStock: 10, price: 50, brand: "Fixture" } });
    expect(response.ok()).toBe(true);
    const product = await response.json();
    if (name.endsWith("valid")) validId = product.id;
    else smallId = product.id;
  }
});

test("Публичные XML и защищённый отчёт согласованы; правила фото отличаются по каналам", async ({ request }) => {
  expect((await request.get("/api/admin/feeds")).status()).toBe(401);
  const response = await request.get("/api/admin/feeds", { headers: { Authorization: "Bearer " + token } });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  const { feeds } = await response.json();
  for (const report of feeds) {
    const xml = await request.get("/" + report.channel + "-feed.xml");
    expect(xml.status()).toBe(200); expect(xml.headers()["content-type"]).toContain("application/xml");
    const text = await xml.text();
    expect(text).toContain(validId);
    expect(report.products.find((row: { id: string }) => row.id === validId).included).toBe(true);
    expect(report.products.find((row: { id: string }) => row.id === smallId).included).toBe(report.channel === "yandex");
    if (report.channel === "merchant") expect(text).not.toContain(smallId);
    else expect(text).toContain(smallId);
  }
});

test("Администратор видит причины исключения, сверяет публичные адреса и скачивает отчёт", async ({ page }) => {
  await page.goto("/admin");
  await page.getByPlaceholder("Логин", { exact: true }).fill("e2e-admin");
  await page.getByPlaceholder("Пароль", { exact: true }).fill("e2e-password");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await page.getByRole("button", { name: "Каталог", exact: true }).click();
  await page.getByRole("button", { name: "Контроль товаров", exact: true }).click();
  const panel = page.getByRole("region", { name: "Проверка товарных выгрузок" });
  await panel.getByRole("button", { name: "Проверить обе выгрузки", exact: true }).click();
  await expect(panel.getByText(/пропущено 0, лишних 0, дублей 0/)).toHaveCount(2);
  await expect(panel.getByText(/Недостаточное разрешение фотографии:/)).toBeVisible();
  const download = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Скачать отчёт Google", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("merchant-feed-report.json");
  const exported = JSON.parse(await readFile((await file.path())!, "utf8"));
  expect(exported.products.find((row: { id: string }) => row.id === smallId).reasons[0].code).toBe("image_too_small");
  await page.route("**/merchant-feed.xml", route => route.fulfill({ status: 503, contentType: "text/plain", body: "Unavailable" }));
  await panel.getByRole("button", { name: "Проверить обе выгрузки", exact: true }).click();
  await expect(panel.getByRole("alert")).toContainText("HTTP 503");
});
