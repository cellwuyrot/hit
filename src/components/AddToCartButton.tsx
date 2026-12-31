"use client";

import { useState, useRef } from "react";
import { addCartItem } from "@/lib/guest-cart";
import { showToast } from "@/components/Toast";
import { packTotal as calculatePackTotal } from "@/lib/product-rules";

function flyToCart(buttonEl: HTMLElement) {
  const cartIcon = document.getElementById("cart-icon");
  if (!cartIcon) return;

  const btnRect = buttonEl.getBoundingClientRect();
  const cartRect = cartIcon.getBoundingClientRect();

  const flyX = cartRect.left - btnRect.left;
  const flyY = cartRect.top - btnRect.top;

  const ghost = document.createElement("div");
  ghost.className = "animate-fly-to-cart";
  ghost.style.cssText = `left:${btnRect.left}px;top:${btnRect.top}px;width:40px;height:40px;border-radius:50%;background:var(--color-primary);display:flex;align-items:center;justify-content:center;`;
  ghost.style.setProperty("--fly-x", `${flyX}px`);
  ghost.style.setProperty("--fly-y", `${flyY}px`);
  ghost.innerHTML = `<svg width="20" height="20" fill="white" viewBox="0 0 24 24"><path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z"/></svg>`;
  document.body.appendChild(ghost);
  setTimeout(() => ghost.remove(), 700);
}

export default function AddToCartButton({ productId, inStock }: { productId: string; inStock: number }) {
  const [added, setAdded] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  const addToCart = async () => {
    try { await addCartItem(productId); }
    catch (e) { showToast(e instanceof Error ? e.message : "Ошибка корзины"); return; }
    if (btnRef.current) flyToCart(btnRef.current);
    window.dispatchEvent(new Event("cart-updated"));
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  return (
    <button ref={btnRef} onClick={addToCart} disabled={inStock === 0}
      className={`flex-1 sm:flex-none px-8 py-3 rounded-lg font-medium transition-all duration-300 ${
        added ? "bg-success text-white scale-95" : inStock === 0 ? "bg-gray-200 text-text-gray cursor-not-allowed" : "bg-primary hover:bg-primary-dark text-white active:scale-95"
      }`}>
      {added ? "Добавлено!" : inStock === 0 ? "Нет в наличии" : "В корзину"}
    </button>
  );
}

export function AddPackButton({ productId, inStock, packSize, price, chooseQuantity = false }: { productId: string; inStock: number; packSize: number; price: number; chooseQuantity?: boolean }) {
  const [addedPack, setAddedPack] = useState(false);
  const [packs, setPacks] = useState(1);
  const [addingPack, setAddingPack] = useState(false);
  const unitPackTotal = calculatePackTotal(price, packSize);
  const maxPacks = Number.isSafeInteger(packSize) && packSize > 1 && Number.isSafeInteger(inStock) &&
    Number.isFinite(unitPackTotal) && unitPackTotal > 0 ? Math.floor(Math.min(inStock, 10_000) / packSize) : 0;
  const packCount = Math.min(packs, maxPacks);
  const btnRef = useRef<HTMLButtonElement>(null);

  const addPack = async () => {
    setAddingPack(true);
    try { await addCartItem(productId, packSize * packCount, true); }
    catch (e) { showToast(e instanceof Error ? e.message : "Ошибка корзины"); return; }
    finally { setAddingPack(false); }
    if (btnRef.current) flyToCart(btnRef.current);
    window.dispatchEvent(new Event("cart-updated"));
    setAddedPack(true);
    setTimeout(() => setAddedPack(false), 2000);
  };

  const packTotal = calculatePackTotal(price, packSize * packCount, packSize);

  if (!maxPacks) return null;

  return (
    <div className="space-y-2">
      {chooseQuantity && (
        <div className="flex items-center justify-between gap-2 text-sm text-text-gray">
          <span>{packSize} шт. в упаковке</span>
          <label className="flex items-center gap-2">
            Упаковок
            <input type="number" min={1} max={maxPacks} value={packCount} className="w-16 rounded-lg border border-border px-2 py-1"
              onChange={(event) => setPacks(Math.max(1, Math.min(maxPacks, Math.trunc(Number(event.target.value)) || 1)))} />
          </label>
        </div>
      )}
    <button ref={btnRef} onClick={addPack} disabled={addingPack}
      className={`w-full px-6 py-3 rounded-lg font-medium transition-all duration-300 text-sm ${
        addedPack ? "bg-success text-white scale-95" : chooseQuantity ? "bg-accent text-text-dark hover:bg-accent-dark" : "bg-white border border-border hover:border-primary text-primary active:scale-95"
      }`}>
      {addedPack ? "Добавлено в корзину" : chooseQuantity ? `В корзину · ${packTotal.toLocaleString("ru-RU")} ₽` : `1 упаковка (${packSize} шт.) — ${packTotal.toLocaleString("ru-RU")} ₽ (скидка 10%)`}
    </button>
    </div>
  );
}
