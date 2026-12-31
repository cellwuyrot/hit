import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const configured = process.env.TOPHITT_STOREFRONT_ENABLED === "1" || process.env.TOPHITT_STOREFRONT_PREVIEW === "1";
const mode = configured ? "configured" : "standard";
let fixture: { image: string; imagePath: string };

test.beforeAll(() => {
  const result = spawnSync("npx", ["tsx", "tests/e2e/storefront.seed.ts"], { env: process.env, encoding: "utf8", shell: process.platform === "win32" });
  expect(result.status, result.stderr).toBe(0);
  const line = result.stdout.split(String.fromCharCode(10)).find(row => row.startsWith("STOREFRONT_FIXTURE="));
  fixture = JSON.parse(line!.slice("STOREFRONT_FIXTURE=".length));
});
test.afterAll(() => { if (fixture) rmSync(fixture.imagePath, { force: true }); });

for (const width of [360, 390, 768, 1366]) test("Витрина: компоновка и товарная лента на ширине " + width, async ({ page }) => {
  await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
  await page.addInitScript(() => {
    const state = { lcp: 0, cls: 0 };
    Object.assign(window, { storefrontMetrics: state });
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) state.lcp = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!(entry as PerformanceEntry & { hadRecentInput: boolean }).hadRecentInput) state.cls += (entry as PerformanceEntry & { value: number }).value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const hero = page.getByRole("region", { name: "Предложение магазина" });
  await expect(hero.locator("svg")).toBeVisible();
  await expect(hero.locator("img, image, foreignObject, video, canvas")).toHaveCount(0);
  await hero.screenshot({ path: "test-results/stage6-vector-hero-" + mode + "-" + width + ".png", animations: "disabled" });
  const track = page.locator(".product-rail-track").first();
  await expect(track).toBeVisible();
  await expect(page.locator(".home-category-card")).toHaveCount(3);
  const geometry = await track.evaluate(element => {
    const trackBox = element.getBoundingClientRect();
    const items = [...element.children].map(child => child.getBoundingClientRect());
    return { top: trackBox.top, width: trackBox.width, cardWidth: items[0].width,
      sameRow: items.every(item => Math.abs(item.top - items[0].top) < 2),
      nextEdge: items[2].left < trackBox.right && items[2].right > trackBox.right,
      desktopCount: items.filter(item => item.left >= trackBox.left - 1 && item.right <= trackBox.right + 2).length,
      overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  expect(geometry.overflow).toBe(false); expect(geometry.sameRow).toBe(true);
  if (width < 768) { expect(geometry.nextEdge).toBe(true); expect(geometry.top).toBeLessThan(760); }
  if (width === 1366) expect(geometry.desktopCount).toBe(5);
  await page.screenshot({ path: "test-results/stage5-" + mode + "-" + width + ".png", animations: "disabled" });
  const metrics = await page.evaluate(() => (window as Window & { storefrontMetrics?: unknown }).storefrontMetrics);
  writeFileSync("test-results/stage5-" + mode + "-" + width + ".json", JSON.stringify({ width, geometry, metrics, note: "Local synthetic run, not field Core Web Vitals. INP p75 requires real-user measurement." }, null, 2));
  await page.locator(".product-rail").first().screenshot({ path: "test-results/stage5-" + mode + "-products-" + width + ".png", animations: "disabled" });
  const next = page.locator(".product-rail").first().getByRole("button", { name: "Следующие товары" });
  await expect(next).toBeEnabled(); await next.click();
  await expect.poll(() => track.evaluate(element => element.scrollLeft)).toBeGreaterThan(100);
  await track.focus(); await page.keyboard.press("Home");
  await expect.poll(() => track.evaluate(element => element.scrollLeft)).toBe(0);
  await page.keyboard.press("End");
  await expect.poll(() => track.evaluate(element => element.scrollLeft + element.clientWidth >= element.scrollWidth - 2)).toBe(true);
  await expect(next).toBeDisabled(); expect(errors).toEqual([]);
});

test("Витрина: уменьшение движения, рефлоу 200% и действия на карточке", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1366, height: 900 });
  const session = await page.context().newCDPSession(page);
  // Эквивалент области 1366 × 900 при 200%: viewport 683 × 450 CSS px, DPR 2.
  await session.send("Emulation.setDeviceMetricsOverride", { width: 683, height: 450, deviceScaleFactor: 2, mobile: false });
  await page.goto("/");
  expect(await page.evaluate(() => innerWidth)).toBe(683);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const category = page.locator(".home-category-card").first();
  await category.focus();
  expect(await category.locator(".home-category-art").evaluate(element => getComputedStyle(element).transform)).toBe("none");
  const track = page.locator(".product-rail-track").first();
  await track.focus(); await page.keyboard.press("ArrowRight");
  await expect.poll(() => track.evaluate(element => element.scrollLeft)).toBeGreaterThan(100);
  await page.keyboard.press("Home");
  await track.locator("article").first().getByRole("button", { name: "В корзину", exact: true }).click();
  await expect(track.locator("article").first().getByRole("button", { name: "Добавлено!" })).toBeVisible();
  await expect(page.locator(".animate-fly-to-cart")).toHaveCount(0);
  await page.screenshot({ path: "test-results/stage5-" + mode + "-zoom200.png", animations: "disabled" });
});

test("Фото: оптимизированные размеры и WebP/AVIF, оригинал доступен для фидов", async ({ page, request }) => {
  await page.goto("/");
  const image = page.locator('.product-rail img[alt^="Витрина STAGE5"]').first();
  await expect(image).toHaveAttribute("srcset", /320w/);
  await expect(image).toHaveAttribute("srcset", /640w/);
  await expect(image).toHaveAttribute("srcset", /960w/);
  const original = await request.get(fixture.image);
  expect(original.status()).toBe(200); expect(original.headers()["content-type"]).toContain("image/png");
  const source = await original.body();
  const variants: { width: number; format: string; bytes: number }[] = [];
  for (const [width, format] of [[320, "webp"], [640, "avif"], [960, "webp"]] as const) {
    const optimized = await request.get("/_next/image?url=" + encodeURIComponent(fixture.image) + "&w=" + width + "&q=75", { headers: { Accept: "image/" + format } });
    expect(optimized.status()).toBe(200); expect(optimized.headers()["content-type"]).toBe("image/" + format);
    const bytes = await optimized.body(); expect(bytes.length).toBeLessThan(source.length);
    expect((await sharp(bytes).metadata()).width).toBe(width);
    variants.push({ width, format, bytes: bytes.length });
  }
  writeFileSync("test-results/stage5-" + mode + "-images.json", JSON.stringify({ sourceBytes: source.length, variants }, null, 2));
});

if (configured) test("Истории: прогресс, клавиатура, свайп, Escape и возврат фокуса", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const trigger = page.getByRole("link", { name: "История STAGE5 1", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog"); await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await dialog.getByRole("button", { name: "Следующая новость" }).click();
  await expect(dialog.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("heading", { name: "История STAGE5 3" })).toBeVisible();
  await dialog.evaluate(element => {
    const start = new Touch({ identifier: 1, target: element, clientX: 80, clientY: 250 });
    element.dispatchEvent(new TouchEvent("touchstart", { touches: [start], bubbles: true }));
    const end = new Touch({ identifier: 1, target: element, clientX: 240, clientY: 255 });
    element.dispatchEvent(new TouchEvent("touchend", { changedTouches: [end], bubbles: true }));
  });
  await expect(dialog.getByRole("heading", { name: "История STAGE5 2" })).toBeVisible();
  await page.keyboard.press("Escape"); await expect(dialog).not.toBeVisible(); await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
});
