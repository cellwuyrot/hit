"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect, useRef, startTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import Ripple from "./Ripple";
import { readGuestCart } from "@/lib/guest-cart";
import InlineSetting from "./InlineSetting";
import { rememberDepartment, useStorefrontDepartment } from "./useStorefrontDepartment";
import { productHref } from "@/lib/storefront-navigation";
import { packTotal } from "@/lib/product-rules";

interface SearchResult {
  id: string;
  name: string;
  slug: string;
  price: number;
  image: string;
  inStock: number;
  packSize: number | null;
  category: { name: string; slug: string };
}

export default function Header({ productMode }: { productMode?: "retail" | "wholesale" }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [cartSwing, setCartSwing] = useState(false);
  const prevCartCount = useRef(0);
  const [suggestions, setSuggestions] = useState<SearchResult[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionsMode, setSuggestionsMode] = useState("");
  const [userLabel, setUserLabel] = useState<string | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const searchRequest = useRef<AbortController | null>(null);
  const searchSequence = useRef(0);
  const router = useRouter();
  const pathname = usePathname();
  const department = useStorefrontDepartment(productMode);
  const retailRoute = pathname === "/" || pathname?.startsWith("/catalog") || pathname === "/import";
  const isWholesale = department === "wholesale";
  const catalogHref = isWholesale ? "/wholesale#wholesale-assortment" : "/catalog";

  useEffect(() => {
    if (productMode) rememberDepartment(productMode);
    else if (pathname === "/wholesale" || retailRoute) rememberDepartment(pathname === "/wholesale" ? "wholesale" : "retail");
  }, [pathname, productMode, retailRoute]);

  useEffect(() => () => {
    clearTimeout(debounceRef.current);
    searchRequest.current?.abort();
    searchSequence.current++;
  }, [department, pathname]);

  useEffect(() => {
    const fetchCart = async () => {
      const token = localStorage.getItem("userToken");
      if (!token) { setCartCount(readGuestCart().reduce((sum, i) => sum + i.quantity, 0)); return; }
      try {
        const res = await fetch("/api/user/cart", { headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) {
          const items = await res.json();
          setCartCount(items.reduce((sum: number, i: { quantity: number }) => sum + i.quantity, 0));
        }
      } catch {}
    };
    fetchCart();
    const interval = setInterval(fetchCart, 10000);

    const handleCartUpdate = () => fetchCart();
    window.addEventListener("cart-updated", handleCartUpdate);
    window.addEventListener("storage", handleCartUpdate);

    return () => { clearInterval(interval); window.removeEventListener("cart-updated", handleCartUpdate); window.removeEventListener("storage", handleCartUpdate); };
  }, []);

  useEffect(() => {
    const adminToken = localStorage.getItem("admin_token");
    const userToken = localStorage.getItem("userToken");
    if (adminToken) {
      startTransition(() => setUserLabel("Админ"));
    } else if (userToken) {
      fetch("/api/user/profile", { headers: { Authorization: `Bearer ${userToken}` } })
        .then((r) => r.ok ? r.json() : null)
        .then((data) => { if (data?.email) setUserLabel(data.email); })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (cartCount > prevCartCount.current && prevCartCount.current >= 0) {
      setCartSwing(true);
      setTimeout(() => setCartSwing(false), 800);
    }
    prevCartCount.current = cartCount;
  }, [cartCount]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (!searchRef.current?.contains(e.target as Node) && !mobileSearchRef.current?.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchInput = (val: string) => {
    setSearchQuery(val);
    const sequence = ++searchSequence.current;
    searchRequest.current?.abort();
    setSuggestions([]);
    setShowSuggestions(false);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (val.trim().length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      searchRequest.current = controller;
      try {
        const params = new URLSearchParams({ q: val.trim(), mode: department });
        const res = await fetch("/api/search?" + params, { signal: controller.signal });
        if (res.ok && sequence === searchSequence.current) {
          const data = await res.json();
          if (sequence !== searchSequence.current) return;
          setSuggestions(data);
          setSuggestionsMode(department);
          setShowSuggestions(data.length > 0);
        }
      } catch {}
    }, 300);
  };

  const handleSearch = () => {
    const q = searchQuery.trim();
    if (q) {
      router.push(`${isWholesale ? "/wholesale" : "/catalog"}?search=${encodeURIComponent(q)}${isWholesale ? "#wholesale-assortment" : ""}`);
      setSearchQuery("");
      setMenuOpen(false);
      setShowSuggestions(false);
    }
  };

  const goToProduct = (slug: string) => {
    router.push(productHref(slug, department));
    setSearchQuery("");
    setShowSuggestions(false);
    setMenuOpen(false);
  };

  const suggestionPrice = (item: SearchResult) => item.inStock <= 0 ? "Нет в наличии" :
    (isWholesale ? packTotal(item.price, item.packSize || 1) : item.price).toLocaleString("ru-RU") + (isWholesale ? " ₽ / уп." : " ₽ / шт.");

  const getImageSrc = (image: string) => {
    if (!image) return "";
    if (image.startsWith("http")) return image;
    if (image.startsWith("/uploads/")) return `/api${image}`;
    if (image.startsWith("/")) return `/api/static${image}`;
    return image;
  };

  return (
    <header className="storefront-header bg-bg-white border-b border-border">
      {/* Top bar */}
      <div className="bg-[#f3f7fa] text-text-gray border-b border-border">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-1.5 sm:py-2 flex items-center justify-between text-[11px] sm:text-sm">
          <div className="flex items-center gap-2 sm:gap-4">
            <InlineSetting settingKey="header-hours" fallback="ПН-ПТ 09:00–18:00" className="" />
            <span className="hidden sm:inline"><InlineSetting settingKey="header-weekend" fallback="СБ-ВС: Выходной" className="" /></span>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <InlineSetting settingKey="header-region" fallback="Москва и МО" className="" />
            <nav aria-label="Отдел магазина" className="flex rounded-full bg-white p-0.5 ring-1 ring-border">
              <Link href={productMode ? pathname : "/"} aria-current={!isWholesale ? "true" : undefined} className={`rounded-full px-3 py-1.5 font-semibold ${!isWholesale ? "bg-primary text-white" : "text-text-dark hover:bg-bg-light"}`}>Розница</Link>
              <Link href={productMode ? `${pathname}?mode=wholesale` : "/wholesale"} aria-current={isWholesale ? "true" : undefined} className={`rounded-full px-3 py-1.5 font-semibold ${isWholesale ? "bg-accent text-text-dark" : "text-text-dark hover:bg-bg-light"}`}>Опт</Link>
            </nav>
          </div>
        </div>
      </div>

      {/* Main header */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 sm:py-4">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          {/* Logo */}
          <Link href={isWholesale ? "/wholesale" : "/"} className="flex-shrink-0">
            <div className="flex items-center gap-2 sm:gap-3">
              <Image src="/logo.png" alt="ТОПХИТ" width={56} height={56} className="w-10 h-10 sm:w-14 sm:h-14 drop-shadow-md" />
              <div>
                <span className="block text-xl sm:text-2xl font-extrabold text-primary leading-tight font-heading tracking-tight">ТОПХИТ</span>
                <InlineSetting settingKey="header-subtitle" fallback="интернет-магазин" as="p" className="text-[10px] sm:text-xs text-text-gray leading-tight tracking-wide" />
              </div>
            </div>
          </Link>

          <Link href={catalogHref} className="hidden lg:inline-flex items-center gap-2 bg-primary text-white font-semibold px-5 py-3 rounded-lg hover:bg-primary-dark"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" /></svg><span>Каталог</span></Link>
          {/* Search with autocomplete */}
          <div className="hidden lg:flex min-w-0 flex-1 max-w-xl" ref={searchRef}>
            <div className="relative w-full">
              <form onSubmit={(e) => { e.preventDefault(); handleSearch(); }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                  aria-label="Поиск товаров" placeholder="Найти товары, категории или бренды"
                  className="w-full bg-bg-light border border-border rounded-lg px-4 py-3 pr-10 focus:border-primary transition-all"
                />
                <button type="submit" aria-label="Поиск" className="absolute right-3 top-1/2 -translate-y-1/2 text-text-gray hover:text-primary transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </button>
              </form>

              {/* Autocomplete dropdown */}
              {showSuggestions && suggestionsMode === department && suggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-border rounded-xl shadow-lg z-50 overflow-hidden autocomplete-dropdown">
                  {suggestions.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => goToProduct(item.slug)}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-bg-light transition-colors text-left"
                    >
                      <div className="w-10 h-10 bg-bg-light rounded-lg flex-shrink-0 overflow-hidden relative">
                        {item.image ? (
                          <Image src={getImageSrc(item.image)} alt="" fill className="object-contain p-1" />
                        ) : (
                          <span className="flex items-center justify-center h-full text-text-light text-xs">📦</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-text-dark truncate">{item.name}</p>
                        <p className="text-xs text-text-gray">{item.category.name}</p>
                      </div>
                      <span className="text-sm font-bold text-text-dark flex-shrink-0">{suggestionPrice(item)}</span>
                    </button>
                  ))}
                  <button
                    onClick={handleSearch}
                    className="w-full py-2.5 text-center text-sm text-primary hover:bg-primary/5 border-t border-border transition-colors"
                  >
                    Показать все результаты
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Action icons */}
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/wishlist" className="hidden sm:flex flex-col items-center text-text-gray hover:text-danger transition-colors relative overflow-hidden rounded-lg px-2 py-1">
              <Ripple />
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              <span className="text-[10px] sm:text-xs mt-0.5">Избранное</span>
            </Link>
            <Link href="/compare" className="hidden sm:flex flex-col items-center text-text-gray hover:text-primary transition-colors relative overflow-hidden rounded-lg px-2 py-1">
              <Ripple />
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <span className="text-[10px] sm:text-xs mt-0.5">Сравнение</span>
            </Link>
            <Link href="/cart" id="cart-icon" className="flex flex-col items-center text-text-gray hover:text-primary transition-colors relative">
              <div className={`relative ${cartSwing ? "animate-cart-swing" : ""}`}>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={cartCount > 0
                    ? "M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z"
                    : "M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                  } />
                </svg>
                {cartCount > 0 && (
                  <span className="absolute -top-2 -right-2 bg-danger text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center animate-count-pulse">
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] sm:text-xs mt-0.5">Корзина</span>
            </Link>
            <Link href={userLabel === "Админ" ? "/admin" : "/account"} className="flex flex-col items-center text-text-gray hover:text-primary transition-colors relative overflow-hidden rounded-lg px-2 py-1">
              <Ripple />
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span className="text-[10px] sm:text-xs mt-0.5 max-w-[80px] truncate">{userLabel || "Вход"}</span>
            </Link>

            {/* Mobile menu toggle */}
            <button
              className="lg:hidden text-text-gray hover:text-primary transition-colors"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
              aria-expanded={menuOpen}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {menuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        <div className="lg:hidden mt-3 relative" ref={mobileSearchRef}>
          <form onSubmit={(e) => { e.preventDefault(); handleSearch(); }} className="relative">
            <input type="search" aria-label="Поиск товаров" value={searchQuery} onChange={(e) => handleSearchInput(e.target.value)} onFocus={() => suggestions.length > 0 && setShowSuggestions(true)} placeholder="Найти товары или бренды" className="w-full bg-bg-light border border-border rounded-lg px-4 py-3 pr-12" />
            <button type="submit" aria-label="Поиск" className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-text-gray"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg></button>
          </form>
          {showSuggestions && suggestionsMode === department && suggestions.length > 0 && <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white border border-border rounded-lg shadow-lg overflow-hidden">{suggestions.map(item => <button key={item.id} onClick={() => goToProduct(item.slug)} className="w-full flex gap-3 justify-between px-4 py-3 hover:bg-bg-light text-left text-sm"><span>{item.name}</span><strong>{suggestionPrice(item)}</strong></button>)}<button onClick={handleSearch} className="w-full p-3 border-t border-border text-primary text-sm">Показать все результаты</button></div>}
        </div>
        {menuOpen && (
          <div className="lg:hidden mt-3 pb-2 border-t border-border pt-3 animate-fade-in">
            <nav className="mt-3 flex flex-col">
              <Link href={catalogHref} className="text-text-dark hover:text-primary hover:bg-bg-light py-2.5 px-3 rounded-lg font-medium transition-colors" onClick={() => setMenuOpen(false)}>Каталог</Link>
              <Link href="/news" className="text-text-dark hover:text-primary hover:bg-bg-light py-2.5 px-3 rounded-lg transition-colors" onClick={() => setMenuOpen(false)}>Новости</Link>
              <Link href="/delivery" className="text-text-dark hover:text-primary hover:bg-bg-light py-2.5 px-3 rounded-lg transition-colors" onClick={() => setMenuOpen(false)}>Доставка</Link>
              <Link href="/about" className="text-text-dark hover:text-primary hover:bg-bg-light py-2.5 px-3 rounded-lg transition-colors" onClick={() => setMenuOpen(false)}>О компании</Link>
              <Link href="/contacts" className="text-text-dark hover:text-primary hover:bg-bg-light py-2.5 px-3 rounded-lg transition-colors" onClick={() => setMenuOpen(false)}>Контакты</Link>
              <div className="border-t border-border my-2" />
              <Link href="/wishlist" className="text-text-dark hover:text-primary hover:bg-bg-light py-2.5 px-3 rounded-lg transition-colors" onClick={() => setMenuOpen(false)}>Избранное</Link>
              <Link href="/compare" className="text-text-dark hover:text-primary hover:bg-bg-light py-2.5 px-3 rounded-lg transition-colors" onClick={() => setMenuOpen(false)}>Сравнение</Link>
              <Link href="/cart" className="text-text-dark hover:text-primary hover:bg-bg-light py-2.5 px-3 rounded-lg transition-colors" onClick={() => setMenuOpen(false)}>Корзина</Link>
              <Link href={userLabel === "Админ" ? "/admin" : "/account"} className="text-text-dark hover:text-primary hover:bg-bg-light py-2.5 px-3 rounded-lg transition-colors" onClick={() => setMenuOpen(false)}>{userLabel || "Вход / Кабинет"}</Link>
              <div className="border-t border-border my-2" />
            </nav>
          </div>
        )}
      </div>

      {/* Navigation bar */}
      <nav className="bg-bg-white border-t border-border hidden lg:block">
        <div className="max-w-7xl mx-auto px-4">
          <ul className="flex items-center gap-4 lg:gap-6 text-sm py-3">
            <li><Link href={catalogHref} className="text-text-dark hover:text-primary font-medium transition-colors">Каталог</Link></li>
            <li><Link href="/news" className="text-text-gray hover:text-primary transition-colors">Новости</Link></li>
            <li><Link href="/delivery" className="text-text-gray hover:text-primary transition-colors">Доставка</Link></li>
            <li><Link href="/about" className="text-text-gray hover:text-primary transition-colors">О компании</Link></li>
            <li><Link href="/contacts" className="text-text-gray hover:text-primary transition-colors">Контакты</Link></li>
          </ul>
        </div>
      </nav>
      <nav aria-label="Быстрые действия" className="storefront-mobile-nav fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-white/95 px-1 pt-1.5 shadow-lg backdrop-blur lg:hidden">
        {[
          { label: "Главная", href: isWholesale ? "/wholesale" : "/", icon: "M3 11l9-8 9 8v9H3z" },
          { label: "Каталог", href: catalogHref, icon: "M4 5h16M4 12h16M4 19h16" },
          { label: "Избранное", href: "/wishlist", icon: "M12 20l-7-7C1 9 7 3 12 8c5-5 11 1 7 5z" },
          { label: cartCount ? `Корзина · ${cartCount}` : "Корзина", href: "/cart", icon: "M3 4h2l3 11h10l3-8H6m3 13h.01m9 0h.01" },
          { label: "Профиль", href: userLabel === "Админ" ? "/admin" : "/account", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8v-2a7 7 0 0 1 14 0v2" },
        ].map((item) => (
          <Link key={item.label} href={item.href} className="flex min-h-11 flex-col items-center justify-center gap-1 px-0.5 text-center text-[10px] font-semibold text-text-gray hover:text-primary">
            <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></svg>
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
