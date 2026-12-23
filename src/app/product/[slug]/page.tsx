import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Link from "next/link";
import Image from "next/image";
import { prisma } from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import { slugify } from "@/lib/slugify";
import AddToCartButton, { AddPackButton } from "@/components/AddToCartButton";
import CompareButton from "@/components/CompareButton";
import ProductGallery from "@/components/ProductGallery";
import CategoryTracker from "@/components/CategoryTracker";
import ProductReviews from "@/components/ProductReviews";
import ProductVideos from "@/components/ProductVideos";
import QuickOrderButton from "@/components/QuickOrderButton";
import StockAlertButton from "@/components/StockAlertButton";
import ScrollReveal from "@/components/ScrollReveal";
import ProductViewTracker from "@/components/ProductViewTracker";
import RecentlyViewed from "@/components/RecentlyViewed";
import { InlineProductName, InlineProductPrice, InlineProductDescription } from "@/components/InlineProductDetails";
import type { Metadata } from "next";

export const revalidate = 60;

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await prisma.product.findFirst({
    where: { slug },
    include: { category: true },
  });
  if (!product) return {};
  const suffix = " — купить в ТОПХИТ";
  const maxNameLen = 70 - suffix.length;
  const trimmedName = product.name.length > maxNameLen ? product.name.slice(0, maxNameLen - 1) + "…" : product.name;
  const title = `${trimmedName}${suffix}`;
  const description = product.description
    ? product.description.slice(0, 155).replace(/\s+\S*$/, "") + "…"
    : `${product.name} по цене ${product.price} ₽. ${product.brand ? `Бренд: ${product.brand}.` : ""} Купить в интернет-магазине ТОПХИТ с доставкой.`;
  const keywords = product.tags
    ? product.tags
    : [product.name, product.brand, product.category.name, "купить", "ТОПХИТ"].filter(Boolean).join(", ");
  return {
    title,
    description,
    keywords,
    openGraph: {
      title,
      description,
      type: "website",
      locale: "ru_RU",
      url: `https://tophitt.ru/product/${slug}`,
      images: product.image ? [{ url: product.image }] : [],
    },
    alternates: { canonical: `https://tophitt.ru/product/${slug}` },
  };
}

export default async function ProductPage({ params, searchParams }: PageProps) {
  const wholesale = (await searchParams).mode === "wholesale";
  const { slug } = await params;
  const includeOpts = {
    category: { include: { parent: true } },
    reviews: {
      where: { published: true },
      orderBy: { createdAt: "desc" as const },
      include: { user: { select: { name: true, email: true } } },
    },
    // Видео с YouTube, прикреплённые к товару в админке (раздел «Видео»).
    // Скрытые (active: false) не показываем покупателям.
    videos: {
      where: { active: true },
      orderBy: [{ order: "asc" as const }, { createdAt: "asc" as const }],
    },
  };
  const product = await prisma.product.findFirst({
    where: { slug },
    include: includeOpts,
  });
  if (!product) {
    const normalized = slugify(decodeURIComponent(slug));
    if (normalized !== slug) {
      const alt = await prisma.product.findFirst({ where: { slug: normalized } });
      if (alt) redirect(`/product/${normalized}${wholesale ? "?mode=wholesale" : ""}`);
    }
    notFound();
  }

  const related = await prisma.product.findMany({
    where: { categoryId: product.categoryId, id: { not: product.id } },
    take: 4,
    include: { category: true },
  });

  const avgRating = product.reviews.length > 0
    ? product.reviews.reduce((sum, r) => sum + r.rating, 0) / product.reviews.length
    : 0;

  const images = [product.image, product.image2, product.image3, product.image4].filter(Boolean);


  const brandName = product.brand || product.category.name || "ТОПХИТ";
  const productDescription = product.description
    || `${product.name}${product.brand ? ` от ${product.brand}` : ""} — купить по цене ${product.price} ₽ в интернет-магазине ТОПХИТ. ${product.category.name}${product.inStock > 0 ? ", в наличии" : ""}. Доставка по Москве и России.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: productDescription,
    image: images.length > 0 ? images : undefined,
    brand: { "@type": "Brand", name: brandName },
    sku: product.code || product.id,
    mpn: product.code || undefined,
    ...(product.barcode ? { gtin13: product.barcode } : {}),
    color: product.color || undefined,
    weight: product.weight ? { "@type": "QuantitativeValue", value: product.weight, unitCode: "KGM" } : undefined,
    category: product.category.name,
    url: `https://tophitt.ru/product/${product.slug}`,
    keywords: product.tags || undefined,
    offers: {
      "@type": "Offer",
      url: `https://tophitt.ru/product/${product.slug}`,
      priceCurrency: "RUB",
      price: product.price,
      availability: product.inStock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "ТОПХИТ" },

    },
    ...(product.reviews.length > 0 ? {
      aggregateRating: { "@type": "AggregateRating", ratingValue: avgRating.toFixed(1), reviewCount: product.reviews.length, bestRating: 5, worstRating: 1 },
      review: product.reviews.slice(0, 5).map((r) => ({
        "@type": "Review", author: { "@type": "Person", name: r.authorName || r.user?.name || r.user?.email.split("@")[0] || "Покупатель" },
        datePublished: r.createdAt.toISOString().split("T")[0], reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 }, reviewBody: r.text || undefined,
      })),
    } : {}),
  };

  const breadcrumbItems = [
    { name: "Главная", url: "https://tophitt.ru/" },
    { name: "Каталог", url: "https://tophitt.ru/catalog" },
    ...(product.category.parent ? [{ name: product.category.parent.name, url: `https://tophitt.ru/catalog/${product.category.parent.slug}` }] : []),
    { name: product.category.name, url: product.category.parent ? `https://tophitt.ru/catalog/${product.category.parent.slug}/${product.category.slug}` : `https://tophitt.ru/catalog/${product.category.slug}` },
    { name: product.name },
  ];

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbItems.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      ...("url" in item ? { item: item.url } : {}),
    })),
  };

  return (
    <>
      <Header productMode={wholesale ? "wholesale" : "retail"} />
      <CategoryTracker categoryId={product.categoryId} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd).replace(/</g, "\\u003c") }} />
      <ProductViewTracker id={product.id} name={product.name} slug={product.slug} price={product.price} image={product.image} />
      <main className="flex-1 bg-bg-light">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
          {/* Breadcrumbs */}
          <nav className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-text-gray mb-4 sm:mb-6 flex-wrap">
            <Link href="/" className="hover:text-primary">Главная</Link>
            <span>/</span>
            <Link href="/catalog" className="hover:text-primary">Каталог</Link>
            <span>/</span>
            {product.category.parent && (
              <>
                <Link href={`/catalog/${product.category.parent.slug}`} className="hover:text-primary">{product.category.parent.name}</Link>
                <span>/</span>
              </>
            )}
            <Link href={product.category.parent ? `/catalog/${product.category.parent.slug}/${product.category.slug}` : `/catalog/${product.category.slug}`} className="hover:text-primary">{product.category.name}</Link>
            <span>/</span>
            <span className="text-text-dark">{product.name}</span>
          </nav>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-8">
            {/* Image Gallery */}
            <ProductGallery
              images={[product.image, product.image2, product.image3, product.image4].filter(Boolean)}
              name={product.name}
              discount={product.oldPrice && product.oldPrice > product.price ? Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100) : 0}
            />

            {/* Info */}
            <div className="min-w-0 rounded-3xl border border-border bg-white p-4 shadow-sm sm:p-7">
              <p className={`mb-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${wholesale ? "bg-amber-100 text-amber-900" : "bg-primary/10 text-primary"}`}>{wholesale ? "Оптовый отдел" : "Розничный отдел"}</p>
              <InlineProductName id={product.id} name={product.name} />

              {/* Availability */}
              <div className="flex items-center gap-2 mb-4">
                {product.inStock > 0 ? (
                  <span className="text-success text-sm font-medium">В наличии</span>
                ) : (
                  <div className="space-y-2">
                    <span className="text-danger text-sm font-medium block">Нет в наличии</span>
                    <StockAlertButton productId={product.id} />
                  </div>
                )}
              </div>

              {/* Price */}
              {wholesale ? (
                <div className="mb-5 rounded-2xl bg-amber-50 p-4">
                  {product.packSize && product.packSize > 1 && product.price > 0 ? (
                    <>
                      <p className="text-sm font-semibold text-amber-900">Цена за упаковку · {product.packSize} шт.</p>
                      <p className="mt-1 text-2xl font-extrabold">{Math.round(product.price * product.packSize * 0.9).toLocaleString("ru-RU")} ₽</p>
                      <p className="mt-1 text-sm text-text-gray">Доступно упаковок: {Math.floor(product.inStock / product.packSize)}</p>
                    </>
                  ) : <p className="font-semibold text-text-dark">Для этого товара нет оптовой упаковки.</p>}
                </div>
              ) : (
                <div className="mb-5 rounded-2xl bg-bg-light p-4">
                  <p className="text-sm font-semibold text-text-gray">Цена за штуку</p>
                  <InlineProductPrice id={product.id} price={product.price} oldPrice={product.oldPrice && product.oldPrice > product.price ? product.oldPrice : null} />
                </div>
              )}

              {/* Details */}
              <div className="space-y-2 mb-4 sm:mb-6 text-xs sm:text-sm">
                {product.brand && <div className="flex gap-2"><span className="text-text-gray w-20 sm:w-28 flex-shrink-0">Бренд:</span><span className="text-text-dark font-medium">{product.brand}</span></div>}
                {product.productType && <div className="flex gap-2"><span className="text-text-gray w-20 sm:w-28 flex-shrink-0">Тип:</span><span className="text-text-dark font-medium">{product.productType}</span></div>}
                {product.color && <div className="flex gap-2"><span className="text-text-gray w-20 sm:w-28 flex-shrink-0">Цвет:</span><span className="text-text-dark font-medium">{product.color}</span></div>}
                {product.packSize && <div className="flex gap-2"><span className="text-text-gray w-20 sm:w-28 flex-shrink-0">В упаковке:</span><span className="text-text-dark font-medium">{product.packSize} шт.</span></div>}
                {product.expirationDate && <div className="flex gap-2"><span className="text-text-gray w-20 sm:w-28 flex-shrink-0">Годен до:</span><span className="text-text-dark font-medium">{product.expirationDate}</span></div>}
                <div className="flex gap-2"><span className="text-text-gray w-20 sm:w-28 flex-shrink-0">Категория:</span><Link href={product.category.parent ? `/catalog/${product.category.parent.slug}/${product.category.slug}` : `/catalog/${product.category.slug}`} className="text-primary hover:underline">{product.category.name}</Link></div>
              </div>

              <div className="mb-4 space-y-3">
                {wholesale ? (
                  <>
                    {product.packSize && product.packSize > 1 && product.price > 0 ? (
                      <AddPackButton productId={product.id} inStock={product.inStock} packSize={product.packSize} price={product.price} chooseQuantity />
                    ) : null}
                    <Link href={`/wholesale?subject=${encodeURIComponent(product.name)}#wholesale-request`} className="inline-flex min-h-11 items-center rounded-xl border border-amber-300 px-4 font-semibold text-amber-950 hover:bg-amber-50">Запросить условия поставки</Link>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <AddToCartButton productId={product.id} inStock={product.inStock} />
                      <CompareButton productId={product.id} productName={product.name} />
                    </div>
                    {product.inStock > 0 && <QuickOrderButton productId={product.id} productName={product.name} />}
                    {product.packSize && product.packSize > 1 ? <Link href="?mode=wholesale" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">Посмотреть цену упаковки</Link> : null}
                  </>
                )}
              </div>

              <div className="bg-white border border-border rounded-xl p-5 mb-6"><h2 className="font-bold text-text-dark mb-2">Доставка и самовывоз</h2><p className="text-sm text-text-gray mb-2">Подробные условия доставки и получения заказа.</p><Link href="/delivery" className="text-primary font-medium text-sm hover:underline">Подробнее об условиях →</Link></div>
              {/* Description */}
              <InlineProductDescription id={product.id} description={product.description} />
            </div>
          </div>

          {/* Videos — блок с видео с YouTube, расположен над отзывами */}
          <ProductVideos
            videos={product.videos.map((v) => ({
              id: v.id,
              title: v.title,
              description: v.description,
              videoId: v.videoId,
            }))}
          />

          {/* Reviews */}
          <ProductReviews
            productId={product.id}
            reviews={product.reviews.map((r) => ({
              id: r.id,
              rating: r.rating,
              text: r.text,
              createdAt: r.createdAt.toISOString(),
              userName: r.authorName || r.user?.name || r.user?.email.split("@")[0] || "Покупатель",
              adminReply: r.adminReply,
            }))}
            avgRating={avgRating}
          />

          {/* Related */}
          {related.length > 0 && (
            <div className="mt-12">
              <h2 className="text-xl font-bold text-text-dark mb-4">Похожие товары</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {related.map((p) => (
                  <Link key={p.id} href={`/product/${p.slug}`}
                    className="bg-bg-white rounded-xl border border-border p-4 hover:shadow-lg transition-shadow">
                    <div className="relative aspect-square mb-3 bg-bg-light rounded-lg flex items-center justify-center overflow-hidden">
                      {p.image ? (
                        <Image src={p.image} unoptimized={/^https?:/.test(p.image)} alt={p.name} fill className="object-contain p-2" />
                      ) : (
                        <span className="text-text-light text-2xl">📦</span>
                      )}
                    </div>
                    <h3 className="text-sm font-medium text-text-dark line-clamp-2 mb-2">{p.name}</h3>
                    <span className="font-bold text-primary">{p.price.toLocaleString("ru-RU")} ₽</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        <RecentlyViewed />
      </main>
      <Footer />
    </>
  );
}
