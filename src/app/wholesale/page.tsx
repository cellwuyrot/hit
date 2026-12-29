import WholesaleInquiry from "@/components/WholesaleInquiry";
import Pagination, { PER_PAGE } from "@/components/Pagination";
import StorefrontImage from "@/components/StorefrontImage";
import { CategoryArt, getCategoryArtwork } from "@/components/storefront/CategoryArt";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { readStorefrontSettings } from "@/lib/storefront-data";
import { AddPackButton } from "@/components/AddToCartButton";
import { catalogFacet } from "@/lib/catalog-labels";
import type { Metadata } from "next";
import Breadcrumbs from "@/components/Breadcrumbs";
import { InlinePageTitle, InlinePageContent } from "@/components/InlinePageContent";


export const revalidate = 60;

export const metadata: Metadata = {
  title: "Оптовые продажи — ТОПХИТ",
  description: "Оптовые поставки от ТОПХИТ — специальные цены для ООО, ИП и физлиц. Скидки от 5% до 20%, доставка по Москве, МО и России. Самовывоз со склада.",
  openGraph: {
    title: "Оптовые продажи — ТОПХИТ",
    description: "Выгодные условия оптовых поставок для бизнеса",
    locale: "ru_RU",
    type: "website",
    url: "https://tophitt.ru/wholesale",
  },
  alternates: { canonical: "https://tophitt.ru/wholesale" },
};

export default async function WholesalePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const filters = await searchParams;
  const value = (key: string) => typeof filters[key] === "string" ? filters[key] : "";
  const categoryFilter = value("category");
  const sort = value("sort");
  const priceFrom = Number(value("priceFrom")) || 0;
  const priceTo = Number(value("priceTo")) || Infinity;
  const subject = value("subject").slice(0, 200);
  const search = typeof filters.search === "string" ? filters.search.trim() : "";
  const [wholesalePage, products, storefront] = await Promise.all([
    prisma.sitePage.findUnique({ where: { slug: "wholesale" } }),
    prisma.product.findMany({
      where: { packSize: { gt: 1 }, inStock: { gt: 1 }, price: { gt: 0 } },
      select: { id: true, name: true, slug: true, image: true, price: true, inStock: true, packSize: true, brand: true, isFeatured: true, category: { select: { name: true, slug: true, parent: { select: { name: true, slug: true } } } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    readStorefrontSettings(),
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
  const packPrice = (product: (typeof inStockPacks)[number]) => Math.round(product.price * (product.packSize ?? 0) * 0.9);
  const visiblePacks = inStockPacks.filter((product) =>
    (!categoryFilter || (product.category.parent ?? product.category).slug === categoryFilter) &&
    packPrice(product) >= priceFrom && packPrice(product) <= priceTo &&
    (!brand || brands.matches.includes(product.brand)) &&
    (!search || `${product.name} ${product.brand}`.toLocaleLowerCase("ru").includes(search.toLocaleLowerCase("ru"))),
  );
  if (sort === "price_asc" || sort === "price_desc") {
    visiblePacks.sort((a, b) => (packPrice(a) - packPrice(b)) * (sort === "price_asc" ? 1 : -1));
  }
  const page = Math.min(Math.max(1, Number.parseInt(value("page"), 10) || 1), Math.max(1, Math.ceil(visiblePacks.length / PER_PAGE)));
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
            <form action="/wholesale#wholesale-assortment" className="mb-5 grid grid-cols-1 gap-2 rounded-2xl bg-bg-light p-3 sm:grid-cols-2 lg:grid-cols-4">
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
              <Link href="/wholesale#wholesale-assortment" className="self-center text-sm font-semibold text-primary">Сбросить фильтры</Link>
            </form>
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
            <Pagination currentPage={page} totalItems={visiblePacks.length} baseParams={filters} anchor="wholesale-assortment" />
          </section>

          <WholesaleInquiry key={subject} subject={subject} />

          <section id="wholesale-documents" className="mb-8 scroll-mt-24 rounded-2xl border border-border bg-bg-white p-5 sm:p-7">
            <h2 className="text-xl font-bold text-text-dark">Договоры и документы</h2>
            <p className="mt-2 text-text-gray">Заключаем договоры поставки. Работаем с системой маркировки «Честный знак» и ФГИС «Меркурий» для товаров, на которые распространяются соответствующие требования.</p>
          </section>

          {wholesalePage?.content ? (
            <div className="bg-bg-white rounded-xl border border-border p-6 md:p-8 mb-8">
              <InlinePageTitle id={wholesalePage.id} title={wholesalePage.title || "Условия оптовых продаж"} as="h2" className="mb-2 text-xl font-bold text-text-dark" />
              <InlinePageContent id={wholesalePage.id} content={wholesalePage.content} />
            </div>
          ) : (
            <>
              {/* Hero banner */}
              <div className="bg-primary rounded-xl p-4 sm:p-6 md:p-8 text-white mb-6 sm:mb-8">
                <h2 className="text-lg sm:text-xl md:text-2xl font-bold mb-2 sm:mb-3">Выгодные условия для бизнеса</h2>
                <p className="text-white/80 text-xs sm:text-sm md:text-base">
                  ТОПХИТ предлагает специальные условия для юридических лиц и индивидуальных предпринимателей.
                  Широкий ассортимент товаров по оптовым ценам с доставкой по Москве и МО.
                </p>
              </div>

              {/* For whom */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-6 sm:mb-8">
                <div className="bg-bg-white rounded-xl border border-border p-4 sm:p-6">
                  <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                    <svg className="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-text-dark mb-2">Юридические лица (ООО, АО)</h3>
                  <ul className="space-y-2 text-sm text-text-gray">
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Работа по договору поставки</li>
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Оплата по безналичному расчёту</li>
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Полный пакет документов (счёт-фактура, накладная, УПД)</li>
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Отсрочка платежа для постоянных клиентов</li>
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Цены указаны без НДС</li>
                  </ul>
                </div>
                <div className="bg-bg-white rounded-xl border border-border p-4 sm:p-6">
                  <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                    <svg className="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-text-dark mb-2">Индивидуальные предприниматели (ИП)</h3>
                  <ul className="space-y-2 text-sm text-text-gray">
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Упрощённый документооборот</li>
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Оплата наличными или по расчётному счёту</li>
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Товарный чек и накладная</li>
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Минимальная сумма заказа от 10 000 &#8381;</li>
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Персональный менеджер</li>
                    <li className="flex items-start gap-2"><span className="text-success mt-0.5">&#8226;</span>Цены указаны без НДС</li>
                  </ul>
                </div>
              </div>

              {/* For individuals */}
              <div className="bg-bg-white rounded-xl border border-border p-4 sm:p-6 mb-6 sm:mb-8">
                <div className="flex flex-col sm:flex-row items-start gap-3 sm:gap-4">
                  <div className="w-12 h-12 bg-success/10 rounded-lg flex items-center justify-center flex-shrink-0">
                    <svg className="w-6 h-6 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-base sm:text-lg font-bold text-text-dark mb-2 sm:mb-3">Физические лица — программа лояльности</h3>
                    <p className="text-sm text-text-gray leading-relaxed mb-3">
                      Мы ценим каждого клиента. Для покупателей — физических лиц действует гибкая система скидок,
                      которая делает каждую следующую покупку выгоднее предыдущей.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                      <div className="bg-bg-light rounded-lg p-4 text-center">
                        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-2">
                          <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>
                        </div>
                        <h4 className="font-medium text-text-dark text-sm mb-1">Накопительные скидки</h4>
                        <p className="text-xs text-text-gray">Чем больше покупок — тем больше ваша персональная скидка. Она растёт автоматически с каждым заказом</p>
                      </div>
                      <div className="bg-bg-light rounded-lg p-4 text-center">
                        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-2">
                          <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" /></svg>
                        </div>
                        <h4 className="font-medium text-text-dark text-sm mb-1">Специальные предложения</h4>
                        <p className="text-xs text-text-gray">Регулярные акции и персональные промокоды для постоянных клиентов. Следите за обновлениями</p>
                      </div>
                      <div className="bg-bg-light rounded-lg p-4 text-center">
                        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-2">
                          <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" /></svg>
                        </div>
                        <h4 className="font-medium text-text-dark text-sm mb-1">Привилегии постоянным</h4>
                        <p className="text-xs text-text-gray">Приоритетное обслуживание, ранний доступ к новинкам и эксклюзивные условия для лояльных покупателей</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pricing tiers */}
              <div className="bg-bg-white rounded-xl border border-border p-4 sm:p-6 mb-6 sm:mb-8">
                <h2 className="text-lg sm:text-xl font-bold text-text-dark mb-3 sm:mb-4">Оптовые скидки</h2>
                <div className="min-w-0 max-w-full overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-3 px-4 text-text-gray font-medium">Сумма заказа</th>
                        <th className="text-center py-3 px-4 text-text-gray font-medium">Скидка</th>
                        <th className="text-left py-3 px-4 text-text-gray font-medium">Условия</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-border/50">
                        <td className="py-3 px-4 text-text-dark font-medium">от 10 000 &#8381;</td>
                        <td className="py-3 px-4 text-center"><span className="bg-success/10 text-success px-3 py-1 rounded-full font-medium">5%</span></td>
                        <td className="py-3 px-4 text-text-gray">Разовый заказ</td>
                      </tr>
                      <tr className="border-b border-border/50">
                        <td className="py-3 px-4 text-text-dark font-medium">от 50 000 &#8381;</td>
                        <td className="py-3 px-4 text-center"><span className="bg-success/10 text-success px-3 py-1 rounded-full font-medium">10%</span></td>
                        <td className="py-3 px-4 text-text-gray">Разовый заказ</td>
                      </tr>
                      <tr className="border-b border-border/50">
                        <td className="py-3 px-4 text-text-dark font-medium">от 100 000 &#8381;</td>
                        <td className="py-3 px-4 text-center"><span className="bg-success/10 text-success px-3 py-1 rounded-full font-medium">15%</span></td>
                        <td className="py-3 px-4 text-text-gray">Разовый заказ или договор</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 text-text-dark font-medium">от 500 000 &#8381;</td>
                        <td className="py-3 px-4 text-center"><span className="bg-primary/10 text-primary px-3 py-1 rounded-full font-medium">Индивидуально</span></td>
                        <td className="py-3 px-4 text-text-gray">Долгосрочный договор поставки</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* How to order */}
              <div className="bg-bg-white rounded-xl border border-border p-4 sm:p-6 mb-6 sm:mb-8">
                <h2 className="text-lg sm:text-xl font-bold text-text-dark mb-3 sm:mb-4">Как оформить оптовый заказ</h2>
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                  {[
                    { step: "1", title: "Заявка", desc: "Отправьте заявку по email или телефону с перечнем товаров" },
                    { step: "2", title: "Расчёт", desc: "Менеджер подготовит коммерческое предложение с оптовыми ценами" },
                    { step: "3", title: "Договор", desc: "Подписание договора поставки (для постоянных клиентов)" },
                    { step: "4", title: "Доставка", desc: "Отгрузка со склада в Москве или доставка транспортной компанией" },
                  ].map((item) => (
                    <div key={item.step} className="text-center">
                      <div className="w-10 h-10 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-2 font-bold">{item.step}</div>
                      <h4 className="font-medium text-text-dark mb-1">{item.title}</h4>
                      <p className="text-xs text-text-gray">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Required docs */}
              <div className="bg-bg-white rounded-xl border border-border p-4 sm:p-6 mb-6 sm:mb-8">
                <h2 className="text-lg sm:text-xl font-bold text-text-dark mb-3 sm:mb-4">Необходимые документы</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  <div>
                    <h3 className="font-medium text-text-dark mb-2">Для ООО / АО:</h3>
                    <ul className="text-sm text-text-gray space-y-1">
                      <li>&#8226; Карточка предприятия (реквизиты)</li>
                      <li>&#8226; Устав (первая и последняя страницы)</li>
                      <li>&#8226; Свидетельство ОГРН / лист записи ЕГРЮЛ</li>
                      <li>&#8226; Свидетельство ИНН</li>
                      <li>&#8226; Доверенность (если подписывает не директор)</li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-medium text-text-dark mb-2">Для ИП:</h3>
                    <ul className="text-sm text-text-gray space-y-1">
                      <li>&#8226; Свидетельство о регистрации ИП / лист записи ЕГРИП</li>
                      <li>&#8226; Свидетельство ИНН</li>
                      <li>&#8226; Паспорт (копия)</li>
                      <li>&#8226; Реквизиты расчётного счёта</li>
                    </ul>
                  </div>
                </div>
              </div>
            </>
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
              <Link href="/catalog" className="inline-block bg-primary text-white px-6 py-2.5 rounded-lg hover:bg-primary-dark font-medium">
                Перейти в каталог
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
