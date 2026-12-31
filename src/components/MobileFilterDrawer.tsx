"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { catalogFilterParams, filterPrice } from "@/lib/storefront-navigation";

interface MobileFilterDrawerProps {
  brands: string[];
  productTypes: string[];
  colors: string[];
  minPrice: number;
  maxPrice: number;
}

export default function MobileFilterDrawer({
  brands,
  productTypes,
  colors,
  minPrice,
  maxPrice,
}: MobileFilterDrawerProps) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  const [priceFrom, setPriceFrom] = useState(filterPrice(searchParams.get("priceFrom"), minPrice));
  const [priceTo, setPriceTo] = useState(filterPrice(searchParams.get("priceTo"), maxPrice));
  const [selectedBrands, setSelectedBrands] = useState<string[]>(searchParams.get("brands")?.split(",").filter(Boolean) || []);
  const [selectedTypes, setSelectedTypes] = useState<string[]>(searchParams.get("types")?.split(",").filter(Boolean) || []);
  const [selectedColors, setSelectedColors] = useState<string[]>(searchParams.get("colors")?.split(",").filter(Boolean) || []);
  const activeCount = (selectedBrands.length > 0 ? 1 : 0) + (selectedTypes.length > 0 ? 1 : 0) +
    (selectedColors.length > 0 ? 1 : 0) + (priceFrom > minPrice || priceTo < maxPrice ? 1 : 0);
  const toggle = (value: string, selected: string[], set: (values: string[]) => void) =>
    set(selected.includes(value) ? selected.filter(entry => entry !== value) : [...selected, value]);

  const apply = () => {
    const params = catalogFilterParams(searchParams, { priceFrom, priceTo, minPrice, maxPrice,
      brands: selectedBrands, types: selectedTypes, colors: selectedColors });
    router.push("?" + params); setOpen(false);
  };
  const reset = () => {
    setPriceFrom(minPrice); setPriceTo(maxPrice);
    setSelectedBrands([]); setSelectedTypes([]); setSelectedColors([]);
    router.push("?" + catalogFilterParams(searchParams)); setOpen(false);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="lg:hidden flex items-center gap-2 min-h-11 px-4 py-2 bg-bg-white border border-border rounded-lg text-sm text-text-dark hover:border-primary transition-colors"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
        </svg>
        Фильтры
        {activeCount > 0 && (
          <span className="bg-primary text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">{activeCount}</span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div role="dialog" aria-modal="true" aria-label="Фильтры каталога" className="absolute right-0 top-0 bottom-0 w-[85%] max-w-sm bg-white animate-slide-in-right overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-border px-4 py-3 flex items-center justify-between z-10">
              <h3 className="font-heading font-bold text-text-dark">Фильтры</h3>
              <button onClick={() => setOpen(false)} aria-label="Закрыть фильтры" className="text-text-gray hover:text-text-dark p-1">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-4 space-y-5">
              {/* Price */}
              <div>
                <h4 className="text-sm font-medium text-text-dark mb-2">Цена</h4>
                <div className="flex items-center gap-2 mb-2">
                  <input aria-label="Цена от" min={0} type="number" value={priceFrom} onChange={(e) => setPriceFrom(Number(e.target.value))}
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" placeholder="От" />
                  <span className="text-text-gray">—</span>
                  <input aria-label="Цена до" min={0} type="number" value={priceTo} onChange={(e) => setPriceTo(Number(e.target.value))}
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" placeholder="До" />
                </div>
                <input type="range" min={minPrice} max={maxPrice} value={priceTo}
                  onChange={(e) => setPriceTo(Number(e.target.value))} className="w-full accent-primary" />
              </div>

              {/* Product types */}
              {productTypes.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-text-dark mb-2">Тип товара</h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {productTypes.map((type) => (
                      <label key={type} className="flex items-center gap-2 text-sm text-text-gray">
                        <input type="checkbox" checked={selectedTypes.includes(type)}
                          onChange={() => toggle(type, selectedTypes, setSelectedTypes)} className="accent-primary rounded" />
                        {type}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Brands */}
              {brands.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-text-dark mb-2">Бренд</h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {brands.map((brand) => (
                      <label key={brand} className="flex items-center gap-2 text-sm text-text-gray">
                        <input type="checkbox" checked={selectedBrands.includes(brand)}
                          onChange={() => toggle(brand, selectedBrands, setSelectedBrands)} className="accent-primary rounded" />
                        {brand}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Colors */}
              {colors.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-text-dark mb-2">Цвет</h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {colors.map((color) => (
                      <label key={color} className="flex items-center gap-2 text-sm text-text-gray">
                        <input type="checkbox" checked={selectedColors.includes(color)}
                          onChange={() => toggle(color, selectedColors, setSelectedColors)} className="accent-primary rounded" />
                        {color}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="sticky bottom-0 bg-white border-t border-border px-4 py-3 flex gap-3">
              <button onClick={reset} className="flex-1 py-2.5 text-sm text-text-gray border border-border rounded-lg hover:text-text-dark transition-colors">
                Сбросить
              </button>
              <button onClick={apply} className="flex-1 py-2.5 text-sm text-white bg-primary hover:bg-primary-dark rounded-lg font-medium transition-colors">
                Применить
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
