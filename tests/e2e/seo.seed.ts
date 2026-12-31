import { prisma } from "../../src/lib/prisma";
async function main() {
  const root = await prisma.category.create({ data: { slug: "seo-stage4", name: "SEO этап 4" } });
  const child = await prisma.category.create({ data: { slug: "seo-pages", name: "Страницы SEO", parentId: root.id } });
  const ids = await prisma.category.create({ data: { slug: "seo-identifiers", name: "Идентификаторы SEO", parentId: root.id } });
  await prisma.category.create({ data: { slug: "seo-empty", name: "Пустой раздел SEO", parentId: root.id } });
  await prisma.product.createMany({ data: Array.from({ length: 35 }, (_, index) => ({
    id: "seo-browser-" + String(index).padStart(2, "0"), name: "SEOStage4 " + String(index).padStart(2, "0"),
    slug: "seo-browser-" + index, price: 100, inStock: 20, packSize: 2, categoryId: child.id,
    createdAt: new Date("2020-01-01T00:00:00Z"),
  })) });
  const barcodes = ["96385074", "036000291452", "4006381333931", "04006381333931", "04936509", ""];
  await prisma.product.createMany({ data: barcodes.map((barcode, index) => ({
    name: "SEO GTIN " + index, slug: "seo-gtin-" + index, price: 100, inStock: 20, packSize: 2,
    brand: index < 4 ? "Настоящий бренд" : "Без бренда", barcode, categoryId: ids.id,
    ...(index === 3 ? { expirationDate: "01.01.2000" } : {}),
  })) });
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
