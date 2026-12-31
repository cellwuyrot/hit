import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { DEFAULT_DELIVERY_TERMS } from "../../src/lib/order-options";

let navPackId = "";
test.beforeAll(() => {
  const result = spawnSync("npx", ["tsx", "tests/e2e/navigation.seed.ts"], { env: process.env, encoding: "utf8", shell: process.platform === "win32" });
  expect(result.status, result.stderr).toBe(0);
  const line = result.stdout.split(String.fromCharCode(10)).find(row => row.startsWith("NAV_FIXTURE="));
  expect(line).toBeTruthy();
  navPackId = JSON.parse(line!.slice("NAV_FIXTURE=".length)).navPackId;
});

test("Оптовая подсказка, категория, похожие товары и возврат назад сохраняют отдел", async ({ page }) => {
  await page.goto("/wholesale");
  const search = page.locator('header input[aria-label="Поиск товаров"]:visible');
  await search.fill("NavStage3 упаковка");
  const suggestion = page.getByRole("button", { name: /NavStage3 упаковка/ }).first();
  await expect(suggestion).toContainText("54 ₽ / уп.");
  await suggestion.click();
  await expect(page).toHaveURL(/\/product\/nav-pack\?mode=wholesale$/);
  await expect(page.getByText("Оптовый отдел", { exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Навигация товара" }).getByRole("link", { name: "Сладости NAV", exact: true }).click();
  await expect(page).toHaveURL(/\/wholesale\?category=nav-sweets#wholesale-assortment$/);
  await expect(page.locator("article")).toHaveCount(2);
  await page.goBack();
  await expect(page).toHaveURL(/\/product\/nav-pack\?mode=wholesale$/);
  const related = page.getByRole("region", { name: "Похожие товары" });
  await expect(related.getByRole("link")).toHaveCount(1);
  await expect(related).toContainText("108 ₽ / упаковка");
  await expect(related).toContainText("4 шт. · Доступно упаковок: 2");
  await related.getByRole("link", { name: /NavStage3 соседняя/ }).click();
  await expect(page).toHaveURL(/\/product\/nav-related\?mode=wholesale$/);
  await page.getByRole("navigation", { name: "Отдел магазина" }).getByRole("link", { name: "Розница", exact: true }).click();
  await expect(page).toHaveURL(/\/product\/nav-related$/);
  await expect(page.getByText("Розничный отдел", { exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Навигация товара" }).getByRole("link", { name: "Сладости NAV", exact: true }).click();
  await expect(page).toHaveURL(/\/catalog\/nav-stage3\/nav-sweets$/);
});

test("Фильтры на компьютере сохраняют поиск и подборку при переходе в категорию и назад", async ({ page }) => {
  await page.goto("/catalog?search=NavStage3&collection=sale&sort=price_desc&page=1&utm_source=stage3");
  let filters = page.getByRole("complementary", { name: "Фильтры каталога" });
  await filters.getByRole("spinbutton", { name: "Цена до", exact: true }).fill("25");
  await filters.getByRole("button", { name: "Применить", exact: true }).click();
  await expect(page).toHaveURL(/priceTo=25/);
  let query = new URL(page.url()).searchParams;
  for (const [key, value] of Object.entries({ search: "NavStage3", collection: "sale", sort: "price_desc", utm_source: "stage3" })) expect(query.get(key)).toBe(value);
  expect(query.has("page")).toBe(false);
  await expect(page.locator("article")).toHaveCount(1);
  await page.locator('a[href^="/catalog/nav-stage3?"]').click();
  await expect(page).toHaveURL(/\/catalog\/nav-stage3\?/);
  await expect(page.locator("article")).toHaveCount(1);
  filters = page.getByRole("complementary", { name: "Фильтры каталога" });
  await filters.getByRole("button", { name: "Сбросить", exact: true }).click();
  await expect(page).not.toHaveURL(/priceTo=/);
  query = new URL(page.url()).searchParams;
  expect(query.get("search")).toBe("NavStage3"); expect(query.get("collection")).toBe("sale");
  await expect(page.locator("article")).toHaveCount(2);
  await page.goBack();
  await expect(filters.getByRole("spinbutton", { name: "Цена до", exact: true })).toHaveValue("25");
  await expect(filters.getByRole("slider")).toHaveValue("25");
  await expect(page.locator("article")).toHaveCount(1);
});

test("Мобильные фильтры сохраняют поиск, подборку и согласуют поле цены с ползунком", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/catalog?search=NavStage3&collection=sale&sort=price_desc&utm_source=mobile");
  await page.getByRole("button", { name: "Фильтры", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Фильтры каталога" });
  await dialog.getByRole("slider").press("Home");
  for (let index = 0; index < 25; index++) await dialog.getByRole("slider").press("ArrowRight");
  await dialog.getByRole("button", { name: "Применить", exact: true }).click();
  await expect(page).toHaveURL(/priceTo=25/);
  const query = new URL(page.url()).searchParams;
  expect(query.get("search")).toBe("NavStage3"); expect(query.get("collection")).toBe("sale");
  expect(query.get("sort")).toBe("price_desc"); expect(query.get("utm_source")).toBe("mobile");
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByRole("button", { name: /Фильтры/ }).click();
  await expect(dialog.getByRole("spinbutton", { name: "Цена до", exact: true })).toHaveValue("25");
  await page.screenshot({ path: "test-results/stage3-mobile-filters.png", fullPage: true, animations: "disabled" });
  await dialog.getByRole("button", { name: "Сбросить", exact: true }).click();
  await expect(page).not.toHaveURL(/priceTo=/);
  await expect(page.locator("article")).toHaveCount(2);
  await page.goBack();
  await expect(page).toHaveURL(/priceTo=25/);
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByRole("button", { name: /Фильтры/ }).click();
  await expect(dialog.getByRole("spinbutton", { name: "Цена до", exact: true })).toHaveValue("25");
});

test("Пагинация и сброс опта сохраняют поиск и категорию; нулевая цена даёт пустую выдачу", async ({ page }) => {
  await page.goto("/wholesale?search=NavStage3&category=nav-pages&brand=NavPage&sort=price_desc&page=2#wholesale-assortment");
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByRole("navigation", { name: "Страницы каталога" }).getByRole("link", { name: "1", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(16);
  const query = new URL(page.url()).searchParams;
  expect(query.get("search")).toBe("NavStage3"); expect(query.get("category")).toBe("nav-pages");
  expect(query.get("brand")).toBe("NavPage"); expect(query.get("sort")).toBe("price_desc");
  await page.getByRole("spinbutton", { name: "Цена упаковки до", exact: true }).fill("0");
  await page.getByRole("button", { name: "Показать", exact: true }).click();
  await expect(page.getByText("Подходящих упаковок сейчас нет.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Сбросить фильтры", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(16);
  expect(new URL(page.url()).searchParams.get("search")).toBe("NavStage3");
  expect(new URL(page.url()).searchParams.get("category")).toBe("nav-pages");
});

test("Цена упаковки и розничная единица явно подписаны; неполная упаковка недоступна", async ({ page }) => {
  await page.goto("/product/nav-pack?mode=wholesale");
  await expect(page.getByText("Цена за упаковку · 3 шт.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Розничная цена за штуку: 19,95 ₽/)).toBeVisible();
  await expect(page.getByRole("button", { name: "В корзину · 54 ₽", exact: true })).toBeVisible();
  const offer = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes => nodes.map(node => JSON.parse(node.textContent || "{}")).find(row => row["@type"] === "Product"));
  expect(offer.offers.price).toBe(19.95);
  await page.goto("/product/nav-incomplete?mode=wholesale");
  await expect(page.getByText("Нет полной упаковки", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /В корзину ·/ })).toHaveCount(0);
  await page.goto("/wholesale");
  await expect(page.getByText(/Накопительные скидки|растёт автоматически с каждым заказом|от 5% до 20%/)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Расчёт оптового заказа" })).toContainText("скидку 10%");
});

test("Доставка, опт, карточка, FAQ и checkout используют одну настройку доставки", async ({ page, request }) => {
  const response = await request.get("/api/pages?slug=delivery_terms");
  const configured = response.ok() ? await response.json() : null;
  const text = configured?.content?.trim() || DEFAULT_DELIVERY_TERMS;
  for (const url of ["/delivery", "/wholesale", "/product/nav-pack?mode=wholesale"]) {
    await page.goto(url); await expect(page.getByText(text, { exact: true })).toBeVisible();
  }
  await page.goto("/catalog/nav-stage3/nav-sweets");
  await page.getByText("Как заказать сладости nav с доставкой?", { exact: true }).click();
  await expect(page.getByText("Добавьте товары в корзину и оформите заказ. " + text + " Также доступен самовывоз.", { exact: true })).toBeVisible();
  await page.evaluate(id => localStorage.setItem("guestCart", JSON.stringify([{ productId: id, quantity: 3, isPack: true }])), navPackId);
  await page.goto("/checkout");
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await expect(page.getByText("Рассчитывается отдельно", { exact: true })).toBeVisible();
});
