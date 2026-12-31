import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const { expiredProductId } = JSON.parse(readFileSync(process.env.E2E_FIXTURE_FILE!, "utf8")) as { expiredProductId: string };

test("Истёкший товар сохраняет страницу, но недоступен на витрине и в разметке", async ({ page }) => {
  await page.goto("/product/e2e-expired");
  await expect(page.getByRole("button", { name: "Нет в наличии", exact: true })).toBeDisabled();
  await expect(page.getByText(/Срок годности по данным каталога истёк/)).toBeVisible();
  await expect(page.getByRole("button", { name: "В корзину", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Купить в 1 клик/ })).toHaveCount(0);
  const product = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes =>
    nodes.map(node => JSON.parse(node.textContent || "{}")).find(value => value["@type"] === "Product"));
  expect(product.offers.availability).toBe("https://schema.org/OutOfStock");
});

test("Старая гостевая корзина: причина блокировки, запрет checkout и возможность удаления", async ({ page }) => {
  await page.addInitScript(id => localStorage.setItem("guestCart", JSON.stringify([{ productId: id, quantity: 1, isPack: false }])), expiredProductId);
  await page.goto("/cart");
  await expect(page.getByText(/Срок годности по данным каталога истёк/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Оформить заказ", exact: true })).toBeDisabled();
  await page.goto("/checkout");
  await expect(page.getByRole("button", { name: "Подтвердить заказ", exact: true })).toBeDisabled();
  await expect(page.getByText("Недоступен", { exact: true })).toBeVisible();
  await page.goto("/cart");
  await page.getByRole("button", { name: "Удалить E2E expired", exact: true }).click();
  await expect(page.getByText("Корзина пуста", { exact: true })).toBeVisible();
});

test("Две упаковки: кнопка и серверная корзина показывают одинаковые 108 рублей", async ({ page }) => {
  await page.goto("/product/e2e-fractional-pack?mode=wholesale");
  await page.getByRole("spinbutton", { name: "Упаковок", exact: true }).fill("2");
  await page.getByRole("button", { name: "В корзину · 108 ₽", exact: true }).click();
  await expect(page.getByRole("button", { name: "Добавлено в корзину", exact: true })).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByText("108 ₽", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Оформить заказ", exact: true })).toBeVisible();
});
