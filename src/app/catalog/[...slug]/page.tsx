import CatalogPills from "@/components/CatalogPills";
import CatalogSort from "@/components/CatalogSort";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import CatalogFilters from "@/components/CatalogFilters";
import MobileFilterDrawer from "@/components/MobileFilterDrawer";
import Pagination, { PER_PAGE } from "@/components/Pagination";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { productBrand, withSaleStock } from "@/lib/product-rules";
import { notFound, permanentRedirect } from "next/navigation";
import { cache, Suspense } from "react";
import type { Metadata } from "next";
import Breadcrumbs from "@/components/Breadcrumbs";
import { getCategoryPath } from "@/lib/slugify";
import { InlineCategoryName, InlineCategorySeoText } from "@/components/InlineCategoryHeader";
import { readCatalogListing } from "@/lib/catalog-listing";
import { catalogPage, pageExists, catalogOrder, listingHref, listingMetadata, listingSeo } from "@/lib/catalog-seo";
import { productStructuredData } from "@/lib/product-structured-data";
import { catalogHref, productHref, singleSearchParams, type CatalogQuery } from "@/lib/storefront-navigation";
import { readDeliveryTerms } from "@/lib/delivery";


export const revalidate = 60;

const resolveCategory = cache(async (slugPath: string) => {
  const slugSegments = slugPath.split("/");
  const leafSlug = slugSegments[slugSegments.length - 1];
  const category = await prisma.category.findUnique({
    where: { slug: leafSlug },
    include: { children: { orderBy: { order: "asc" } }, parent: true },
  });
  if (!category) return null;

  if (slugSegments.length === 2) {
    if (!category.parent || category.parent.slug !== slugSegments[0]) return null;
  } else if (slugSegments.length === 1) {
    // ok
  } else {
    return null;
  }
  return category;
});

async function prepareCategory(slug: string[], rawQuery: CatalogQuery, query: Record<string, string | undefined>) {
  const category = await resolveCategory(slug.join("/"));
  if (!category) notFound();
  const categoryPath = getCategoryPath(category);
  if (slug.length === 1 && category.parent) permanentRedirect(listingHref(categoryPath, rawQuery));
  const page = catalogPage(query.page);
  if (page === null) notFound();
  const listing = await readCatalogListing(JSON.stringify(query), JSON.stringify([category.id, ...category.children.map(child => child.id)]));
  if (!pageExists(page, listing.totalCount)) notFound();
  return { category, categoryPath, page, listing };
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const rawQuery = await searchParams;
  const query = singleSearchParams(rawQuery);
  const { category, categoryPath, page, listing } = await prepareCategory(slug, rawQuery, query);
  const title = category.metaTitle || category.name + " — купить в ТОПХИТ";
  const description = category.metaDescription || "Купить " + category.name + " в магазине ТОПХИТ. Цены, наличие и характеристики товаров. Доставка и самовывоз.";
  const metadata = listingMetadata(categoryPath, query, page, title, description);
  return { ...metadata, robots: { index: listing.products.length > 0 && listingSeo(categoryPath, query, page).index, follow: true } };
}

interface PageProps {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<CatalogQuery>;
}

async function CategoryContent({
  slugSegments,
  searchParams,
}: {
  slugSegments: string[];
  searchParams: Record<string, string | undefined>;
}) {
  const category = await resolveCategory(slugSegments.join("/"));
  if (!category) notFound();

  const categoryPath = getCategoryPath(category);

  const search = searchParams.search?.trim();
  const sort = searchParams.sort || "popular";
  const { where, products: catProducts, brandFacet, typeFacet, totalCount, now } = await readCatalogListing(
    JSON.stringify(searchParams), JSON.stringify([category.id, ...category.children.map(child => child.id)]),
  );
  const page = catalogPage(searchParams.page)!;
  const skip = (page - 1) * PER_PAGE;
  const rawProducts = await prisma.product.findMany({
    where, orderBy: catalogOrder(sort), include: { category: { include: { parent: true } } }, take: PER_PAGE, skip,
  });
  const products = rawProducts.map(product => withSaleStock(product, now));

  const allBrands = brandFacet.labels;
  const allTypes = typeFacet.labels;
  const allColors = [...new Set(catProducts.map((p) => p.color).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
  const prices = catProducts.map((p) => p.price);
  const minPrice = Math.min(...prices, 0);
  const maxPrice = Math.max(...prices, 10000);

  const minCatPrice = catProducts.length ? Math.min(...catProducts.map((p) => p.price)) : 0;
  const maxCatPrice = catProducts.length ? Math.max(...catProducts.map((p) => p.price)) : 0;
  const brandsInCat = [...new Set(catProducts.filter(product => product.inStock > 0).map(product => productBrand(product.brand)).filter(Boolean))];
  const inStockCount = catProducts.filter((p) => p.inStock > 0).length;

  const deliveryTerms = await readDeliveryTerms();
  const faqItems: { q: string; a: string }[] = [
    {
      q: `Сколько стоит ${category.name.toLowerCase()} в ТОПХИТ?`,
      a: catProducts.length ? `Цены на ${category.name.toLowerCase()} — от ${minCatPrice} ₽ до ${maxCatPrice} ₽.` : "Товары в этой категории пока не добавлены.",
    },
    {
      q: `Какие бренды ${category.name.toLowerCase()} есть в наличии?`,
      a: brandsInCat.length > 0
        ? `В наличии ${inStockCount} товаров от брендов: ${brandsInCat.slice(0, 10).join(", ")}${brandsInCat.length > 10 ? ` и ещё ${brandsInCat.length - 10}` : ""}.`
        : `В наличии ${inStockCount} товаров из категории ${category.name}.`,
    },
    {
      q: `Как заказать ${category.name.toLowerCase()} с доставкой?`,
      a: "Добавьте товары в корзину и оформите заказ. " + deliveryTerms + " Также доступен самовывоз.",
    },
  ];

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: category.name,
    description: category.metaDescription || `Купить ${category.name} в магазине ТОПХИТ`,
    url: listingSeo(categoryPath, searchParams, page).canonical,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: totalCount,
      itemListElement: products.map((p, i) => ({
        "@type": "ListItem",
        position: skip + i + 1,
        url: "https://tophitt.ru" + productHref(p.slug),
        item: productStructuredData(p),
      })),
    },
  };

  const breadcrumbItems = [
    { label: "Каталог", href: catalogHref("/catalog", searchParams) },
    ...(category.parent ? [{ label: category.parent.name, href: catalogHref(`/catalog/${category.parent.slug}`, searchParams) }] : []),
    { label: category.name },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionLd).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, "\\u003c") }} />
      <Breadcrumbs items={breadcrumbItems} />

      <InlineCategoryName id={category.id} name={category.name} />
      <InlineCategorySeoText id={category.id} seoText={category.seoText || ""} />

      {category.children.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          {category.children.map((sub) => (
            <Link key={sub.id} href={catalogHref(`/catalog/${category.slug}/${sub.slug}`, searchParams)}
              className="px-4 py-2 bg-bg-white border border-border rounded-lg text-sm text-text-gray hover:text-primary hover:border-primary/30 transition-colors">
              {sub.name}
            </Link>
          ))}
        </div>
      )}

      <div className="flex gap-6">
        <div className="hidden lg:block w-60 flex-shrink-0">
          <CatalogFilters
            key={category.id + JSON.stringify(searchParams)}
            brands={allBrands}
            productTypes={allTypes}
            colors={allColors}
            minPrice={minPrice}
            maxPrice={maxPrice}
          />
        </div>

        <div className="flex-1 min-w-0">
          <CatalogPills params={searchParams} />
          <div className="lg:hidden mb-4"><MobileFilterDrawer key={category.id + JSON.stringify(searchParams)} brands={allBrands} productTypes={allTypes} colors={allColors} minPrice={minPrice} maxPrice={maxPrice} /></div>
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <p className="text-sm text-text-gray">
              {search ? <span>Поиск: «{search}» — </span> : null}{"Подобрано: "}
              <strong className="text-text-dark">{totalCount}{" товаров"}</strong>
              {Math.ceil(totalCount / PER_PAGE) > 1 ? <span className="text-text-light">{` (стр. ${page} из ${Math.ceil(totalCount / PER_PAGE)})`}</span> : null}
            </p>
            <div className="flex items-center gap-2 text-sm">
              
              <CatalogSort current={sort} searchParams={searchParams} />
            </div>
          </div>

          {products.length === 0 ? (
            <div className="bg-bg-white rounded-xl border border-border p-12 text-center">
              <svg className="w-16 h-16 text-text-light mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <p className="text-text-gray text-lg font-medium">Товары не найдены</p>
              <p className="text-text-light text-sm mt-2 mb-4">Попробуйте изменить параметры фильтра или посмотреть все товары</p>
              <Link href="/catalog" className="inline-block px-6 py-2.5 bg-primary text-white rounded-lg text-sm hover:bg-primary-dark transition-colors">Все товары</Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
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

          <Pagination pathname={categoryPath} currentPage={page} totalItems={totalCount} baseParams={searchParams} />
        </div>
      </div>

      {/* FAQ section — visible for SEO */}
      <section className="mt-8 border-t border-border pt-6">
        <h2 className="text-lg font-semibold text-text-dark mb-4">Часто задаваемые вопросы</h2>
        <div className="space-y-4">
          {faqItems.map((item, i) => (
            <details key={i} className="bg-bg-white border border-border rounded-lg">
              <summary className="px-4 py-3 cursor-pointer text-sm font-medium text-text-dark hover:text-primary transition-colors">
                {item.q}
              </summary>
              <p className="px-4 pb-3 text-sm text-text-gray leading-relaxed">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}


export default async function CategoryPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const rawQuery = await searchParams;
  const resolvedParams = singleSearchParams(rawQuery);
  await prepareCategory(slug, rawQuery, resolvedParams);

  return (
    <>
      <Header />
      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <Suspense fallback={<div className="text-center py-12 text-text-gray">Загрузка...</div>}>
            <CategoryContent slugSegments={slug} searchParams={resolvedParams} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}
