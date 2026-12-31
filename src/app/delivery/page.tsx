import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { prisma } from "@/lib/prisma";
import type { Metadata } from "next";
import Breadcrumbs from "@/components/Breadcrumbs";
import { InlinePageTitle, InlinePageContent } from "@/components/InlinePageContent";
import { readDeliveryTerms } from "@/lib/delivery";
import { DELIVERY_METHODS, PICKUP_ADDRESS } from "@/lib/order-options";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Доставка — ТОПХИТ | Москва и вся Россия",
  description:
    "Информация о доставке и самовывозе товаров ТОПХИТ. Уточните условия у менеджера.",
  openGraph: {
    title: "Доставка — ТОПХИТ",
    description:
      "Информация о доставке и самовывозе товаров ТОПХИТ.",
    locale: "ru_RU",
    type: "website",
    url: "https://tophitt.ru/delivery",
  },
  alternates: { canonical: "https://tophitt.ru/delivery" },
};

export default async function DeliveryPage() {
  const [deliveryPage, terms] = await Promise.all([
    prisma.sitePage.findUnique({ where: { slug: "delivery" } }),
    readDeliveryTerms(),
  ]);

  return (
    <>
      <Header />
      <main className="flex-1 bg-bg-light">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-6 sm:py-8">
          <Breadcrumbs items={[{ label: "Доставка" }]} />

          <div className="bg-bg-white rounded-xl border border-border p-4 sm:p-6 md:p-8 mb-6 sm:mb-8">
            {deliveryPage ? (
              <>
                <InlinePageTitle
                  id={deliveryPage.id}
                  title={deliveryPage.title || "Доставка"}
                  as="h1"
                  className="text-xl sm:text-2xl md:text-3xl font-bold text-text-dark mb-4 sm:mb-6"
                />
                <InlinePageContent
                  id={deliveryPage.id}
                  content={deliveryPage.content}
                />
              </>
            ) : (
              <>
                <h1 className="text-3xl font-bold text-text-dark mb-4">Доставка и самовывоз</h1>
                <p className="text-text-gray">Выберите способ получения при оформлении заказа.</p>
              </>
            )}
          </div>
          <section className="bg-white rounded-2xl border border-border p-6 mb-8">
            <h2 className="font-bold text-lg mb-3">Условия доставки</h2>
            <p className="text-text-gray whitespace-pre-wrap">{terms}</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-bg-light p-4"><h3 className="font-semibold">Москва и Московская область</h3><p className="mt-1 text-sm text-text-gray">Курьерская доставка.</p></div>
              <div className="rounded-xl bg-bg-light p-4"><h3 className="font-semibold">Санкт-Петербург и Ленинградская область</h3><p className="mt-1 text-sm text-text-gray">Доставляем заказы по региону.</p></div>
              <div className="rounded-xl bg-bg-light p-4"><h3 className="font-semibold">Способы получения</h3><p className="mt-1 text-sm text-text-gray">При оформлении: {DELIVERY_METHODS.map(method => method.label).join(", ")}.</p></div>
              <div className="rounded-xl bg-bg-light p-4"><h3 className="font-semibold">Самовывоз</h3><p className="mt-1 text-sm text-text-gray">{PICKUP_ADDRESS}</p></div>
              <div className="rounded-xl bg-bg-light p-4"><h3 className="font-semibold">Заказы через площадки</h3><p className="mt-1 text-sm text-text-gray">Покупки через Авито и Ozon оформляются на соответствующих площадках по их условиям.</p></div>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
