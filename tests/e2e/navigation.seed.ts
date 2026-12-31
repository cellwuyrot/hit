import { prisma } from "../../src/lib/prisma";
async function main() {
  const navRoot = await prisma.category.create({ data: { name: "Навигация NAV", slug: "nav-stage3" } });
  const navCategory = await prisma.category.create({ data: { name: "Сладости NAV", slug: "nav-sweets", parentId: navRoot.id } });
  const pageCategory = await prisma.category.create({ data: { name: "Страницы NAV", slug: "nav-pages", parentId: navRoot.id } });
  const navPack = await prisma.product.create({ data: { name: "NavStage3 упаковка", slug: "nav-pack", price: 19.95,
    oldPrice: 25, inStock: 15, packSize: 3, brand: "NavBrand", categoryId: navCategory.id } });
  await prisma.product.createMany({ data: [
    { name: "NavStage3 соседняя", slug: "nav-related", price: 30, oldPrice: 40, inStock: 8, packSize: 4 },
    { name: "NavStage3 поштучно", slug: "nav-piece", price: 10, inStock: 20, packSize: 1 },
    { name: "NavStage3 неполная", slug: "nav-incomplete", price: 10, inStock: 2, packSize: 3 },
    { name: "NavStage3 просрочена", slug: "nav-expired", price: 10, inStock: 9, packSize: 3, expirationDate: "01.01.2000" },
  ].map(product => ({ ...product, brand: "NavBrand", categoryId: navCategory.id })) });
  await prisma.product.createMany({ data: Array.from({ length: 17 }, (_, index) => ({
    name: "NavStage3 страница " + String(index + 1).padStart(2, "0"), slug: "nav-page-" + (index + 1),
    price: 100 + index, inStock: 8, packSize: 2, brand: "NavPage", categoryId: pageCategory.id,
  })) });
  console.log("NAV_FIXTURE=" + JSON.stringify({ navPackId: navPack.id }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
