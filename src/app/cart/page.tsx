"use client";

import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Link from "next/link";
import Image from "next/image";
import { useState, useEffect, startTransition } from "react";
import { useCheckoutCart, type CheckoutCartItem as CartItem } from "@/components/useCheckoutCart";
import { useStorefrontDepartment } from "@/components/useStorefrontDepartment";
import { productHref } from "@/lib/storefront-navigation";
import { packTotal } from "@/lib/product-rules";

interface RecommendedProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
  oldPrice?: number | null;
  image: string;
  inStock: number;
  packSize: number | null;
  category: { slug: string; name: string };
}

export default function CartPage() {
  const department = useStorefrontDepartment();
  const { items, hasUnavailable, canCheckout, loading, error, subtotal, discount: discountAmount, total, promoCode: appliedCode, updateQty, removeItem, applyPromo: checkPromo, removePromo, clearCart } = useCheckoutCart();
  const [recommendations, setRecommendations] = useState<RecommendedProduct[]>([]);
  const [promoCode, setPromoCode] = useState("");

  useEffect(() => {
    if (items.length === 0) { startTransition(() => setRecommendations([])); return; }
    const categoryIds = [...new Set(items.map((i) => i.product.categoryId).filter(Boolean))];
    const excludeIds = items.map((i) => i.productId);
    const params = new URLSearchParams();
    params.set("mode", department);
    const controller = new AbortController();
    params.set("recommend", "cart");
    if (categoryIds.length > 0) params.set("categories", categoryIds.join(","));
    params.set("exclude", excludeIds.join(","));
    params.set("limit", "4");

    fetch(`/api/products/recommend?${params}`, { signal: controller.signal })
      .then((r) => r.ok ? r.json() : [])
      .then((data) => { if (!controller.signal.aborted) startTransition(() => setRecommendations(Array.isArray(data) ? data : data ? [data] : [])); })
      .catch(() => {});
    return () => controller.abort();
  }, [items, department]);

  const commitQtyInput = (item: CartItem, input: HTMLInputElement, isPack: boolean) => {
    const currentDisplay = isPack
      ? (item.product.packSize ? Math.round(item.quantity / item.product.packSize) : 1)
      : item.quantity;
    const parsed = parseInt(input.value, 10);
    if (isNaN(parsed) || parsed < 1) {
      input.value = String(currentDisplay);
      return;
    }
    if (parsed === currentDisplay) {
      input.value = String(currentDisplay);
      return;
    }
    if (isPack) {
      const ps = item.product.packSize || item.quantity;
      updateQty(item.productId, parsed * ps, true);
    } else {
      updateQty(item.productId, parsed, false);
    }
  };

  const getItemPrice = (item: CartItem) => item.lineTotal;

  const applyPromo = async () => { if (promoCode.trim()) await checkPromo(promoCode.trim()); };

  return (
    <>
      <Header />
      <main className="flex-1 bg-bg-light">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-6 sm:py-8">
          <h1 className="text-xl sm:text-2xl font-bold text-text-dark mb-4 sm:mb-6">Корзина</h1>

          {error && <div className="mb-4"><p role="alert" className="text-danger">{error}</p><button onClick={() => void clearCart()} className="text-primary text-sm mt-2">Очистить корзину</button></div>}
          {loading && <p className="text-text-gray text-center py-8">Загрузка...</p>}

          {!loading && items.length === 0 && (
            <div className="bg-bg-white rounded-xl border border-border p-8 text-center">
              <p className="text-text-gray mb-4">Корзина пуста</p>
              <Link href={department === "wholesale" ? "/wholesale#wholesale-assortment" : "/catalog"} className="inline-block bg-primary text-white px-6 py-2.5 rounded-lg hover:bg-primary-dark transition-colors font-medium">
                Перейти в каталог
              </Link>
            </div>
          )}

          {!loading && items.length > 0 && (
            <>
              <div className="space-y-3">
                {items.map((item) => (
                  <div key={item.id} className={`bg-bg-white rounded-xl border ${item.isPack ? "border-green-300" : "border-border"} p-3 sm:p-4`}>
                    <div className="flex items-center gap-3 sm:gap-4">
                      <div className="w-12 h-12 sm:w-16 sm:h-16 bg-bg-light rounded-lg flex items-center justify-center text-xl flex-shrink-0 overflow-hidden relative">{item.product.image ? <Image src={item.product.image} unoptimized={/^https?:/.test(item.product.image)} alt="" fill sizes="64px" className="object-contain" /> : <span aria-hidden="true">▧</span>}</div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-text-dark text-sm sm:text-base truncate">{item.product.name}</h3>
                        {item.unavailable && <p role="status" className="text-sm text-danger">{item.unavailableReason}</p>}
                        <p className="text-xs sm:text-sm text-text-gray">
                          {item.isPack
                            ? `🟢 ${item.product.packSize ? Math.round(item.quantity / item.product.packSize) : 1} уп. × ${item.product.packSize || item.quantity} шт. = ${item.quantity} шт. — скидка 10%`
                            : `${item.product.price.toLocaleString("ru-RU")} ₽ за шт.`}
                        </p>
                      </div>
                      <button aria-label={`Удалить ${item.product.name}`} onClick={() => removeItem(item.productId, item.isPack)} className="text-text-gray hover:text-danger transition-colors flex-shrink-0">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                    <div className="flex items-center justify-between mt-3 pl-[3.75rem] sm:pl-[5rem]">
                      {item.isPack ? (
                        <div className="flex items-center gap-2">
                          <button onClick={() => {
                            const ps = item.product.packSize || item.quantity;
                            updateQty(item.productId, item.quantity - ps, true);
                          }} className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-green-300 flex items-center justify-center hover:bg-green-50 text-sm text-green-600">−</button>
                          <input
                            key={`pack-qty-${item.quantity}`}
                            type="number"
                            min={1}
                            inputMode="numeric"
                            defaultValue={item.product.packSize ? Math.round(item.quantity / item.product.packSize) : 1}
                            onBlur={(e) => commitQtyInput(item, e.currentTarget, true)}
                            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                            className="w-12 sm:w-14 h-7 sm:h-8 text-center font-medium text-sm text-green-700 border border-green-300 rounded-lg focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            aria-label="Количество упаковок"
                          />
                          <span className="text-sm font-medium text-green-700">уп.</span>
                          <button onClick={() => {
                            const ps = item.product.packSize || item.quantity;
                            updateQty(item.productId, item.quantity + ps, true);
                          }} className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-green-300 flex items-center justify-center hover:bg-green-50 text-sm text-green-600">+</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button onClick={() => updateQty(item.productId, item.quantity - 1, false)} className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-border flex items-center justify-center hover:bg-bg-light text-sm">−</button>
                          <input
                            key={`qty-${item.quantity}`}
                            type="number"
                            min={1}
                            inputMode="numeric"
                            defaultValue={item.quantity}
                            onBlur={(e) => commitQtyInput(item, e.currentTarget, false)}
                            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                            className="w-12 sm:w-14 h-7 sm:h-8 text-center font-medium text-sm border border-border rounded-lg focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            aria-label="Количество"
                          />
                          <button onClick={() => updateQty(item.productId, item.quantity + 1, false)} className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-border flex items-center justify-center hover:bg-bg-light text-sm">+</button>
                        </div>
                      )}
                      <p className={`font-bold text-sm sm:text-base ${item.isPack ? "text-green-600" : "text-primary"}`}>{item.unavailable ? "Недоступен" : getItemPrice(item).toLocaleString("ru-RU") + " ₽"}</p>
                    </div>
                  </div>
                ))}
              </div>
              {/* Promo code */}
              <div className="mt-4 bg-bg-white rounded-xl border border-border p-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="Промокод"
                    className="min-w-0 flex-1 border border-border rounded-lg px-3 py-2 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <button onClick={applyPromo} className="px-4 py-2 bg-primary/10 text-primary rounded-lg text-sm font-medium hover:bg-primary/20 transition-colors">
                    Применить
                  </button>
                </div>
                
                {appliedCode && (
                  <div className="flex items-center justify-between mt-2 text-sm">
                    <span className="text-success">Промокод «{appliedCode}» применён</span>
                    <button onClick={() => { void removePromo(); setPromoCode(""); }} className="text-text-gray hover:text-danger text-xs">Убрать</button>
                  </div>
                )}
              </div>

              {/* Summary */}
              <div className="mt-4 bg-bg-white rounded-xl border border-border p-4 sm:p-6">
                <div className="space-y-2 mb-4">
                  <div className="flex justify-between text-sm text-text-gray">
                    <span>Сумма товаров ({items.reduce((s, i) => s + i.quantity, 0)} шт.)</span>
                    <span>{subtotal.toLocaleString("ru-RU")} ₽</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-sm text-success">
                      <span>Скидка по промокоду</span>
                      <span>-{discountAmount.toLocaleString("ru-RU")} ₽</span>
                    </div>
                  )}
                  <div className="border-t border-border pt-2 flex justify-between">
                    <span className="text-lg font-bold text-text-dark">Итого за товары</span>
                    <span className="text-lg font-bold text-text-dark">{total.toLocaleString("ru-RU")} ₽</span>
                  </div>
                </div>
                <p className="mb-3 text-xs text-text-gray">Стоимость доставки рассчитывается отдельно и не включена в сумму товаров.</p>
                {hasUnavailable && <p role="alert" className="mb-3 text-sm text-danger">Удалите недоступные товары или уменьшите количество перед оформлением. В сумму включены только доступные позиции.</p>}
                {!canCheckout ? <button disabled className="w-full rounded-lg bg-gray-200 px-8 py-3 text-lg text-text-gray">Оформить заказ</button> : <Link href="/checkout" className="block w-full bg-accent hover:bg-accent-dark text-white px-8 py-3 rounded-lg transition-colors font-medium text-lg text-center">Оформить заказ</Link>}
              </div>
              {recommendations.length > 0 && (
                <div className="mt-6 sm:mt-8">
                  <h2 className="text-base sm:text-lg font-bold text-text-dark mb-3 sm:mb-4">Вам также может понравиться</h2>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
                    {recommendations.map((rec) => (
                      <Link key={rec.id} href={productHref(rec.slug, department)} className="bg-bg-white rounded-xl border border-border p-3 hover:shadow-lg transition-shadow group">
                        <div className="relative aspect-square mb-2 bg-bg-light rounded-lg flex items-center justify-center overflow-hidden">
                          {rec.image ? (
                            <Image src={rec.image} unoptimized={/^https?:/.test(rec.image)} alt={rec.name} fill className="object-contain p-2 group-hover:scale-105 transition-transform" />
                          ) : (
                            <div className="text-text-light text-2xl">📦</div>
                          )}
                          {department === "retail" && rec.oldPrice && rec.oldPrice > rec.price && (
                            <span className="absolute top-1 left-1 bg-danger text-white text-xs font-bold px-1.5 py-0.5 rounded">
                              -{Math.round(((rec.oldPrice - rec.price) / rec.oldPrice) * 100)}%
                            </span>
                          )}
                        </div>
                        <h3 className="text-xs font-medium text-text-dark line-clamp-2 mb-1 group-hover:text-primary transition-colors">{rec.name}</h3>
                        <p className="text-sm font-bold text-text-dark">{(department === "wholesale" ? packTotal(rec.price, rec.packSize!) : rec.price).toLocaleString("ru-RU")} ₽{department === "wholesale" ? " / упаковка" : " / шт."}</p>
                        <p className="text-xs text-text-gray">{rec.category.name}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
