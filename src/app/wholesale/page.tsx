import WholesaleInquiry from "@/components/WholesaleInquiry";
import Pagination, { PER_PAGE } from "@/components/Pagination";
import StorefrontImage from "@/components/StorefrontImage";
import { CategoryArt, getCategoryArtwork } from "@/components/storefront/CategoryArt";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { packWhere } from "@/lib/availability";
import { packTotal } from "@/lib/product-rules";
import { catalogSearchWhere } from "@/lib/catalog-search";
import { filterPrice, singleSearchParams, type CatalogQuery } from "@/lib/storefront-navigation";
import { readDeliveryTerms } from "@/lib/delivery";
import { DELIVERY_METHODS, PICKUP_ADDRESS } from "@/lib/order-options";
import { readStorefrontSettings } from "@/lib/storefront-data";
import { AddPackButton } from "@/components/AddToCartButton";
import { catalogFacet } from "@/lib/catalog-labels";
import type { Metadata } from "next";
import { catalogPage, pageExists, listingMetadata } from "@/lib/catalog-seo";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import { InlinePageTitle, InlinePageContent } from "@/components/InlinePageContent";


export const revalidate = 60;

const wholesaleMetadata: Metadata = {
  title: "Оптовые продажи — ТОПХИТ",
  description: "Оптовые поставки от ТОПХИТ для ООО, ИП и физлиц. Покупка полными упаковками со скидкой 10%. Договорные условия по запросу, доставка и самовывоз.",
  openGraph: {
    title: "Оптовые продажи — ТОПХИТ",
    description: "Выгодные условия оптовых поставок для бизнеса",
    locale: "ru_RU",
    type: "website",
    url: "https://tophitt.ru/wholesale",
  },
  alternates: { canonical: "https://tophitt.ru/wholesale" },
};

export async function generateMetadata({ searchParams }: { searchParams: Promise<CatalogQuery> }): Promise<Metadata> {
  const query = singleSearchParams(await searchParams);
  const page = catalogPage(query.page);
  if (page === null) notFound();
  return { ...wholesaleMetadata, ...listingMetadata("/wholesale", query, page, wholesaleMetadata.title as string, wholesaleMetadata.description!) };
}

export default async function WholesalePage({ searchParams }: { searchParams: Promise<CatalogQuery> }) {
  const filters = singleSearchParams(await searchParams);
  const page = catalogPage(filters.page);
  if (page === null) notFound();
  const value = (key: string) => typeof filters[key] === "string" ? filters[key] : "";
  const categoryFilter = value("category");
  const sort = value("sort");
  const priceFrom = filterPrice(value("priceFrom"), 0);
  const priceTo = filterPrice(value("priceTo"), Infinity);
  const subject = value("subject").slice(0, 200);
  const search = typeof filters.search === "string" ? filters.search.trim() : "";
  const available = await packWhere();
  const searchWhere = await catalogSearchWhere(search);
  const [wholesalePage, products, storefront, deliveryTerms] = await Promise.all([
    prisma.sitePage.findUnique({ where: { slug: "wholesale" } }),
    prisma.product.findMany({
      where: { AND: [available, searchWhere] },
      select: { id: true, name: true, slug: true, image: true, price: true, inStock: true, packSize: true, brand: true, isFeatured: true, category: { select: { name: true, slug: true, parent: { select: { name: true, slug: true } } } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    readStorefrontSettings(),
    readDeliveryTerms(),
  ]);
  const inStockPacks = products.filter((product) => product.packSize !== null && product.inStock >= product.packSize);
  const categories = new Map<string, { name: string; count: number }>();
  const featuredArt = new Map<string, (typeof inStockPacks)[number]>();
  for (const product of inStockPacks) {
    const root = product.category.parent ?? product.category;
    categories.set(root.slug, { name: root.name, count: (categories.get(root.slug)?.count ?? 0) + 1 });
    const selected = featuredArt.get(root.slug);
    if (product.image && (!selected || (product.isFeatured && !selected.isFeatured))) {
      featuredArt.set(root.slug, product);
    }
  }
  const heroImages = [...new Set([...featuredArt.values()].map(product => product.image))].slice(0, 3);
  const brand = typeof filters.brand === "string" ? filters.brand : "";
  const brands = catalogFacet(inStockPacks.map((product) => product.brand), brand ? [brand] : []);
  const selectedCategoryName = inStockPacks.find(product => product.category.slug === categoryFilter)?.category.name || categories.get(categoryFilter)?.name;
  const packPrice = (product: (typeof inStockPacks)[number]) => packTotal(product.price, product.packSize!);
  const visiblePacks = inStockPacks.filter((product) =>
    (!categoryFilter || product.category.slug === categoryFilter || product.category.parent?.slug === categoryFilter) &&
    packPrice(product) >= priceFrom && packPrice(product) <= priceTo &&
    (!brand || brands.matches.includes(product.brand)),
  );
  if (sort === "price_asc" || sort === "price_desc") {
    visiblePacks.sort((a, b) => (packPrice(a) - packPrice(b)) * (sort === "price_asc" ? 1 : -1));
  }
  if (!pageExists(page, visiblePacks.length)) notFound();
  const visiblePage = visiblePacks.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const categoryHref = (category: string) => {
    const query = new URLSearchParams(Object.entries({
      search, brand, sort, priceFrom: value("priceFrom"), priceTo: value("priceTo"), category,
    }).filter(([, entry]) => entry));
    return `/wholesale${query.size ? `?${query}` : ""}#wholesale-assortment`;
  };
  const inquiryHref = (name: string) => {
    const query = new URLSearchParams(Object.entries({ search, brand, sort, category: categoryFilter,
      priceFrom: value("priceFrom"), priceTo: value("priceTo"), page: String(page), subject: name.trim().slice(0, 200),
    }).filter(([, entry]) => entry));
    return `/wholesale?${query}#wholesale-request`;
  };

  return (
    <>
      <Header />
      <main className="min-w-0 flex-1 bg-bg-light">
        <div className="mx-auto w-full max-w-7xl px-3 py-6 sm:px-4 sm:py-8">
          <Breadcrumbs items={[{ label: "Оптовые продажи" }]} />
          <div className={`grid overflow-hidden rounded-3xl bg-linear-to-br from-text-dark to-primary-dark text-white ${heroImages.length ? "md:grid-cols-[1.05fr_1fr]" : ""}`}>
            <div className="p-6 sm:p-10 lg:p-12">
              <h1 className="max-w-xl font-heading text-4xl leading-tight font-extrabold sm:text-5xl">{storefront.wholesaleTitle}</h1>
              <p className="mt-4 max-w-xl leading-relaxed text-blue-100">{storefront.wholesaleIntro}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href="#wholesale-assortment" className="rounded-full bg-accent px-5 py-3 text-sm font-bold text-text-dark">Смотреть ассортимент</a>
                <a href="#wholesale-request" className="rounded-full border border-white/45 px-5 py-3 text-sm font-bold">Запросить условия</a>
              </div>
            </div>
            {heroImages.length > 0 && <div aria-hidden="true" className="pointer-events-none relative flex min-h-42 items-center justify-center gap-2 overflow-hidden bg-blue-400/10 px-6 py-5">
              <span className="absolute inset-x-7 bottom-4 h-10 rounded-[50%] bg-amber-300/25 blur-xl" />
              {heroImages.map((src, index) => (
                <span key={src} className={`relative aspect-square w-[31%] max-w-43 rounded-2xl bg-white shadow-xl ${index === 0 ? "-rotate-8" : index === 1 ? "-translate-y-2" : "rotate-8"}`}>
                  <StorefrontImage src={src} alt="" sizes="(max-width: 640px) 25vw, 172px" className="object-contain p-2 sm:p-3" />
                </span>
              ))}
            </div>}
          </div>
          <section aria-label="Условия опта" className="my-5 grid gap-2.5 sm:grid-cols-3">
            <a href="#wholesale-assortment" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/40">
              <strong className="block font-heading">Заказ упаковками</strong>
              <span className="mt-1 block text-sm text-text-gray">Цены и наличие по каждой позиции</span>
            </a>
            <a href="#wholesale-documents" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/40">
              <strong className="block font-heading">Договор и документы</strong>
              <span className="mt-1 block text-sm text-text-gray">«Честный знак» и «Меркурий»</span>
            </a>
            <Link href="/delivery" className="rounded-2xl border border-border bg-white p-4 hover:border-primary/40">
              <strong className="block font-heading">Отгрузка по России</strong>
              <span className="mt-1 block text-sm text-text-gray">Способы и условия доставки</span>
            </Link>
          </section>

          <section aria-labelledby="wholesale-assortment" className="mb-8 rounded-3xl border border-border bg-bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 id="wholesale-assortment" className="scroll-mt-24 font-heading text-2xl font-extrabold text-text-dark">Товары упаковками</h2>
              <a href="#wholesale-request" className="font-semibold text-primary hover:underline">Запросить условия поставки</a>
            </div>
            <nav aria-label="Категории упаковок" className="mb-4 grid snap-x auto-cols-[74%] grid-flow-col gap-2 overflow-x-auto pb-3 sm:auto-cols-[42%] lg:auto-cols-[25%]">
              <Link href={categoryHref("")} aria-current={!categoryFilter ? "true" : undefined}
                className={`snap-start rounded-2xl border p-3 ${!categoryFilter ? "border-primary bg-primary/10" : "border-border bg-bg-light hover:border-primary"}`}>
                <strong className="block">Все категории</strong>
                <span className="text-sm text-text-gray">Позиций: {inStockPacks.length}</span>
              </Link>
              {[...categories].map(([slug, { name, count }]) => {
                const art = getCategoryArtwork(slug);
                const selected = slug === categoryFilter;
                return (
                  <Link key={slug} href={categoryHref(slug)} aria-current={selected ? "true" : undefined}
                    className={`group relative isolate min-h-23 snap-start overflow-hidden rounded-2xl border p-3 ${art.background} ${selected ? "border-primary ring-1 ring-inset ring-primary" : "border-transparent hover:border-primary/50"}`}>
                    <strong className="relative z-10 block max-w-[62%] text-sm">{name}</strong>
                    <span className="relative z-10 mt-1 block text-xs text-text-gray">Позиций: {count}</span>
                    <span className="absolute right-0 bottom-0 h-[88%] w-[52%]"><CategoryArt shapes={art.shapes} /></span>
                  </Link>
                );
              })}
            </nav>
            <form key={JSON.stringify(filters)} action="/wholesale#wholesale-assortment" className="mb-5 grid grid-cols-1 gap-2 rounded-2xl bg-bg-light p-3 sm:grid-cols-2 lg:grid-cols-4">
              <input type="hidden" name="category" value={categoryFilter} />
              <input name="search" defaultValue={search} aria-label="Поиск по оптовому каталогу" placeholder="Найти товар" className="min-h-11 min-w-0 rounded-lg border border-border px-3" />
              <select name="brand" defaultValue={brand} aria-label="Бренд" className="min-h-11 min-w-0 rounded-lg border border-border px-3">
                <option value="">Все бренды</option>
                {brands.labels.map((label) => <option key={label} value={label}>{label}</option>)}
              </select>
              <input type="number" min="0" name="priceFrom" defaultValue={value("priceFrom")} aria-label="Цена упаковки от" placeholder="Цена упаковки от" className="min-h-11 min-w-0 rounded-lg border border-border px-3" />
              <input type="number" min="0" name="priceTo" defaultValue={value("priceTo")} aria-label="Цена упаковки до" placeholder="Цена упаковки до" className="min-h-11 min-w-0 rounded-lg border border-border px-3" />
              <select name="sort" defaultValue={sort} aria-label="Сортировка упаковок" className="min-h-11 min-w-0 rounded-lg border border-border px-3"><option value="">По названию</option><option value="price_asc">Сначала дешевле</option><option value="price_desc">Сначала дороже</option></select>
              <button className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-white">Показать</button>
              <Link href={"/wholesale?" + new URLSearchParams(Object.entries({ search, sort, category: categoryFilter }).filter(([, entry]) => entry)) + "#wholesale-assortment"} className="self-center text-sm font-semibold text-primary">Сбросить фильтры</Link>
            </form>
            {categoryFilter && <p className="mb-2 text-sm font-semibold text-text-dark">Категория: {selectedCategoryName || "выбранный раздел"}</p>}
            <p className="mb-3 text-sm text-text-gray">Найдено позиций: {visiblePacks.length}</p>
            {visiblePacks.length === 0 ? (
              <p className="text-text-gray">Подходящих упаковок сейчас нет.</p>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {visiblePage.map((product) => (
                  <article key={product.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-white p-3 shadow-sm sm:flex-row sm:p-4">
                    <Link href={`/product/${product.slug}?mode=wholesale`} aria-label={product.name} className="relative aspect-square w-28 shrink-0 overflow-hidden rounded-xl bg-amber-50 sm:w-32">
                      {product.image && <StorefrontImage src={product.image} alt="" sizes="128px" className="object-contain p-2 drop-shadow-md" />}
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <Link href={`/product/${product.slug}?mode=wholesale`} className="font-semibold text-text-dark hover:text-primary">{product.name}</Link>
                      {product.brand && <p className="text-xs text-text-gray">{product.brand}</p>}
                      <p className="text-lg font-extrabold">{packPrice(product).toLocaleString("ru-RU")} ₽ <span className="text-xs font-medium text-text-gray">за упаковку</span></p>
                      <p className="text-xs font-medium text-success">● Доступно упаковок: {Math.floor(product.inStock / (product.packSize ?? 1))}</p>
                      <AddPackButton productId={product.id} inStock={product.inStock} packSize={product.packSize ?? 0} price={product.price} chooseQuantity />
                      <Link href={inquiryHref(product.name)} className="self-start text-sm font-medium text-primary hover:underline">Запросить условия по товару</Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <Pagination pathname="/wholesale" currentPage={page} totalItems={visiblePacks.length} baseParams={filters} anchor="wholesale-assortment" />
          </section>

          <WholesaleInquiry key={subject} subject={subject} />

          <section id="wholesale-documents" className="mb-8 scroll-mt-24 rounded-2xl border border-border bg-bg-white p-5 sm:p-7">
            <h2 className="text-xl font-bold text-text-dark">Договоры и документы</h2>
            <p className="mt-2 text-text-gray">Заключаем договоры поставки. Работаем с системой маркировки «Честный знак» и ФГИС «Меркурий» для товаров, на которые распространяются соответствующие требования.</p>
          </section>

          <section aria-label="Расчёт оптового заказа" className="mb-6 space-y-3 rounded-2xl border border-border bg-white p-5 sm:p-7">
            <h2 className="text-xl font-bold text-text-dark">Как рассчитывается заказ упаковками</h2>
            <p className="text-sm text-text-gray">Цена упаковки включает скидку 10% от стоимости входящих в неё штук. Цена одной упаковки округляется до рубля, затем умножается на число упаковок.</p>
            <p className="text-sm text-text-gray">Промокод применяется к сумме товаров по условиям акции. Дополнительные договорные скидки и условия поставки согласуются с менеджером в коммерческом предложении.</p>
          </section>
          <section aria-label="Доставка оптового заказа" className="mb-6 space-y-3 rounded-2xl border border-border bg-white p-5 sm:p-7">
            <h2 className="text-xl font-bold text-text-dark">Доставка и самовывоз</h2>
            <p className="whitespace-pre-wrap text-sm text-text-gray">{deliveryTerms}</p>
            <p className="text-sm text-text-gray">При оформлении: {DELIVERY_METHODS.filter(method => method.value !== "pickup").map(method => method.label).join(", ")}.</p>
            <p className="text-sm text-text-gray">{PICKUP_ADDRESS}</p>
            <Link href="/delivery" className="inline-block text-sm font-semibold text-primary hover:underline">Все условия доставки →</Link>
          </section>
          <section aria-label="Этапы договорной поставки" className="mb-6 rounded-2xl border border-border bg-white p-5 sm:p-7">
            <h2 className="mb-3 text-xl font-bold text-text-dark">Поставка по договору</h2>
            <ol className="grid gap-3 text-sm text-text-gray sm:grid-cols-3">
              <li><strong className="block text-text-dark">1. Заявка</strong>Укажите товары и объём поставки.</li>
              <li><strong className="block text-text-dark">2. Согласование</strong>Менеджер подтвердит цены, документы, оплату и доставку.</li>
              <li><strong className="block text-text-dark">3. Отгрузка</strong>После согласования заказа и условий оплаты.</li>
            </ol>
          </section>

          {wholesalePage?.content && (
            <section aria-label="Договорные условия" className="mb-8 rounded-xl border border-border bg-white p-5 sm:p-7">
              <h2 className="mb-2 text-xl font-bold text-text-dark">Индивидуальные договорные условия</h2>
              <p className="mb-4 text-sm text-text-gray">Условия ниже относятся к поставке по согласованию с менеджером. Расчёт интернет-заказа указан в разделе «Как рассчитывается заказ упаковками».</p>
              <InlinePageTitle id={wholesalePage.id} title={wholesalePage.title || "Условия поставки"} as="h3" className="mb-2 font-bold text-text-dark" />
              <InlinePageContent id={wholesalePage.id} content={wholesalePage.content} />
            </section>
          )}

          {/* Contact */}
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 sm:p-6 text-center">
            <h2 className="text-lg sm:text-xl font-bold text-text-dark mb-2">Свяжитесь с нами</h2>
            <p className="text-text-gray text-xs sm:text-sm mb-3 sm:mb-4">Оставьте заявку и наш менеджер свяжется с вами в течение рабочего дня</p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a href="tel:+79362568950" className="flex items-center gap-2 text-primary font-bold text-lg hover:underline">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
                +7 (936) 256-89-50
              </a>
              <a href="mailto:opt@tophitt.ru" className="flex items-center gap-2 text-primary font-bold hover:underline">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                opt@tophitt.ru
              </a>
            </div>
            <div className="mt-4">
              <Link href="#wholesale-assortment" className="inline-block bg-primary text-white px-6 py-2.5 rounded-lg hover:bg-primary-dark font-medium">
                Перейти в оптовый каталог
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
