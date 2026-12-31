import { prisma } from "../../src/lib/prisma";
import { storefrontDefaults, storefrontSettingsSlug } from "../../src/lib/storefront-settings";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

async function main() {
  const file = "stage5-e2e-" + path.basename(path.dirname(process.env.E2E_FIXTURE_FILE!)) + ".png";
  const imagePath = path.join(process.cwd(), "public", "uploads", file);
  await mkdir(path.dirname(imagePath), { recursive: true });
  const pixels = Buffer.alloc(1600 * 1200 * 3);
  for (let index = 0; index < pixels.length; index++) pixels[index] = ((index * 17) ^ (index >> 7) ^ (index >> 15)) & 255;
  await sharp(pixels, { raw: { width: 1600, height: 1200, channels: 3 } }).png().toFile(imagePath);
  const image = "/api/uploads/" + file;
  const categories: { id: string }[] = [];
  for (const [index, [slug, name]] of [
    ["produkty-pitaniya", "Продукты питания"], ["tovary-dlya-doma", "Товары для дома"],
    ["elektronika", "Электроника"], ["bytovaya-khimiya", "Бытовая химия"],
  ].entries()) categories.push(await prisma.category.create({ data: { slug, name, order: index - 100 } }));
  const products = await Promise.all(Array.from({ length: 12 }, (_, index) => prisma.product.create({ data: {
    name: "Витрина STAGE5 товар " + (index + 1), slug: "stage5-product-" + index,
    categoryId: categories[index < 9 ? 0 : index - 8].id, price: 100 + index, oldPrice: 150,
    inStock: 30, packSize: 3, isFeatured: true, image, createdAt: new Date(Date.now() + index * 1000),
  } })));
  const stories = await Promise.all([1, 2, 3].map(index => prisma.news.create({ data: {
    title: "История STAGE5 " + index, slug: "stage5-story-" + index, image, published: true,
    content: "Текст истории для чтения и проверки управления. ".repeat(50),
  } })));
  await prisma.sitePage.upsert({ where: { slug: storefrontSettingsSlug }, create: {
    slug: storefrontSettingsSlug, title: "Макет", content: "{}",
  }, update: {} });
  await prisma.sitePage.update({ where: { slug: storefrontSettingsSlug }, data: { content: JSON.stringify({
    ...storefrontDefaults, fallbackCategories: categories.slice(0, 3).map(category => category.id),
    collections: [{ categoryId: categories[0].id, title: "Подборка STAGE5" }],
    recommendationIds: products.slice(0, 5).map(product => product.id), storyIds: stories.map(story => story.id),
  }) } });
  console.log("STOREFRONT_FIXTURE=" + JSON.stringify({ image, imagePath }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
