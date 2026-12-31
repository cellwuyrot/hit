import CatalogPills from "@/components/CatalogPills";
import CatalogSort from "@/components/CatalogSort";
import CategoryBrowser from "@/components/CategoryBrowser";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import CatalogFilters from "@/components/CatalogFilters";
import MobileFilterDrawer from "@/components/MobileFilterDrawer";
import Pagination, { PER_PAGE } from "@/components/Pagination";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { withSaleStock } from "@/lib/product-rules";
import { Suspense } from "react";
import type { Metadata } from "next";
import Breadcrumbs from "@/components/Breadcrumbs";
import { SkeletonProductGrid } from "@/components/Skeleton";
import { readCatalogListing } from "@/lib/catalog-listing";
import { catalogPage, pageExists, catalogOrder, listingMetadata } from "@/lib/catalog-seo";
import { notFound } from "next/navigation";
import { catalogHref, singleSearchParams, type CatalogQuery } from "@/lib/storefront-navigation";


export const revalidate = 60;

const catalogMetadata: Metadata = {
  title: "Каталог товаров — ТОПХИТ | Опт и розница по ценам от производителя",
  description: "Каталог ТОПХИТ — продукты, бытовая химия, товары для дома оптом и в розницу. Скидка 10% при покупке упаковкой. Доставка по Москве и МО, самовывоз со склада.",
  openGraph: {
    title: "Каталог товаров — ТОПХИТ | Опт и розница",
    description: "Продукты, бытовая химия, товары для дома — от 1 штуки или упаковками со скидкой 10%",
    locale: "ru_RU",
    type: "website",
    url: "https://tophitt.ru/catalog",
    images: [{ url: "https://tophitt.ru/opengraph-image", width: 1200, height: 630 }],
  },
  alternates: { canonical: "https://tophitt.ru/catalog" },
};

async function validateCatalogPage(query: Record<string, string | undefined>) {
  const page = catalogPage(query.page);
  if (page === null) notFound();
  const listing = await readCatalogListing(JSON.stringify(query));
  if (!pageExists(page, listing.totalCount)) notFound();
  return page;
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const query = singleSearchParams(await searchParams);
  const page = await validateCatalogPage(query);
  const metadata = listingMetadata("/catalog", query, page, catalogMetadata.title as string, catalogMetadata.description!);
  return { ...catalogMetadata, ...metadata, openGraph: { ...catalogMetadata.openGraph, ...metadata.openGraph } };
}

interface PageProps {
  searchParams: Promise<CatalogQuery>;
}

async function CatalogContent({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const search = searchParams.search?.trim();
  const sort = searchParams.sort || "popular";
  const { where, products: allProducts, brandFacet, typeFacet, totalCount, now } = await readCatalogListing(JSON.stringify(searchParams));
  const page = catalogPage(searchParams.page)!;
  const skip = (page - 1) * PER_PAGE;
  const [rawProducts, categories] = await Promise.all([
    prisma.product.findMany({ where, orderBy: catalogOrder(sort), include: { category: true }, take: PER_PAGE, skip }),
    prisma.category.findMany({
      where: { parentId: null }, orderBy: { order: "asc" },
      include: { _count: { select: { products: true } }, children: { orderBy: { order: "asc" }, include: { _count: { select: { products: true } } } } },
    }),
  ]);
  const products = rawProducts.map(product => withSaleStock(product, now));

  const allBrands = brandFacet.labels;
  const allTypes = typeFacet.labels;
  const allColors = [...new Set(allProducts.map((p) => p.color).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
  const { minPrice, maxPrice } = allProducts.reduce((range, p) => ({ minPrice: Math.min(range.minPrice, p.price), maxPrice: Math.max(range.maxPrice, p.price) }), { minPrice: 0, maxPrice: 10000 });

  const totalPages = Math.ceil(totalCount / PER_PAGE);

  return (
    <div className="flex flex-col lg:flex-row gap-5 lg:gap-8">
      <div className="hidden lg:block w-60 flex-shrink-0">
        <CatalogFilters
          key={JSON.stringify(searchParams)}
          brands={allBrands}
          productTypes={allTypes}
          colors={allColors}
          minPrice={minPrice}
          maxPrice={maxPrice}
        />

        <div className="mt-4 bg-bg-white rounded-xl border border-border p-5">
          <h3 className="font-bold text-text-dark mb-3">Категории</h3>
          <ul className="space-y-1">
            {categories.filter((cat) => cat._count.products || cat.children.some((child) => child._count.products)).map((cat) => (
              <li key={cat.id}>
                <Link
                  href={catalogHref(`/catalog/${cat.slug}`, searchParams)}
                  className="text-sm font-medium text-text-dark hover:text-primary transition-colors flex justify-between py-1"
                >
                  <span>{cat.name}</span>
                  <span className="text-text-light">({cat._count.products + (cat.children?.reduce((sum: number, c: { _count: { products: number } }) => sum + c._count.products, 0) || 0)})</span>
                </Link>
                {cat.children && cat.children.length > 0 && (
                  <ul className="ml-4 mt-1 mb-2 space-y-1 border-l-2 border-border pl-3">
                    {cat.children.filter((child) => child._count.products).map((sub: { id: string; slug: string; name: string; _count: { products: number } }) => (
                      <li key={sub.id}>
                        <Link
                          href={catalogHref(`/catalog/${cat.slug}/${sub.slug}`, searchParams)}
                          className="text-xs text-text-gray hover:text-primary transition-colors flex justify-between py-0.5"
                        >
                          <span>{sub.name}</span>
                          <span className="text-text-light">({sub._count.products})</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <CatalogPills params={searchParams} />
        {!search && !searchParams.collection && <CategoryBrowser params={searchParams} categories={categories.map((category) => ({ ...category, children: category.children.filter((child) => child._count.products > 0) })).filter((category) => category._count.products > 0 || category.children.length > 0)} />}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-2 sm:gap-3">
          <MobileFilterDrawer
            key={JSON.stringify(searchParams)}
            brands={allBrands}
            productTypes={allTypes}
            colors={allColors}
            minPrice={minPrice}
            maxPrice={maxPrice}
          />
        </div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-2 sm:gap-3">
          <p className="text-xs sm:text-sm text-text-gray">
            {search ? <span>{"Поиск: \u00AB"}{search}{"\u00BB \u2014 "}</span> : null}
            {"Подобрано: "}
            <strong className="text-text-dark">{totalCount}{" товаров"}</strong>
            {totalPages > 1 ? <span className="text-text-light">{` (стр. ${page} из ${totalPages})`}</span> : null}
          </p>
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm">
            
            <CatalogSort current={sort} searchParams={searchParams} />
          </div>
        </div>

        {products.length === 0 ? (
          <div className="bg-bg-white rounded-xl border border-border p-8 sm:p-12 text-center">
            <svg className="w-12 h-12 sm:w-16 sm:h-16 text-text-light mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <p className="text-text-gray text-base sm:text-lg font-medium">Товары не найдены</p>
            <p className="text-text-light text-xs sm:text-sm mt-2 mb-4">Попробуйте изменить параметры фильтра или посмотреть все товары</p>
            <Link href="/catalog" className="inline-block px-6 py-2.5 bg-primary text-white rounded-lg text-sm hover:bg-primary-dark transition-colors">Все товары</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                id={product.id}
                name={product.name}
                slug={product.slug}
                price={product.price}
                oldPrice={product.oldPrice}
                image={product.image}
                inStock={product.inStock}
                categorySlug={product.category.slug}
                brand={product.brand}
                weight={product.weight}
                volume={product.volume}
              />
            ))}
          </div>
        )}

        <Pagination pathname="/catalog" currentPage={page} totalItems={totalCount} baseParams={searchParams} />
      </div>
    </div>
  );
}


export default async function CatalogPage({ searchParams }: PageProps) {
  const resolvedParams = singleSearchParams(await searchParams);
  await validateCatalogPage(resolvedParams);
  return (
    <>
      <Header />
      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
          <Breadcrumbs items={[{ label: "Каталог" }]} />

          <h1 className="text-3xl sm:text-4xl font-bold text-text-dark mb-2">Каталог товаров</h1>
          <p className="text-text-gray text-sm mb-4 sm:mb-6">Выберите категорию и найдите нужные товары</p>

          <Suspense fallback={<SkeletonProductGrid count={8} />}>
            <CatalogContent searchParams={resolvedParams} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}
