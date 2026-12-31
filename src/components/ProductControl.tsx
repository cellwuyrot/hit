"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import FeedControlPanel from "@/components/FeedControlPanel";
import { daysToExpiry, productBrand, saleStock, validGtin } from "@/lib/product-rules";

type Row = {
  id: string; name: string; brand: string; barcode: string; hasPicture?: boolean;
  category?: { name: string }; price: number; inStock: number; expirationDate: string;
};

function issues(row: Row, now: number) {
  const days = daysToExpiry(row.expirationDate, now);
  const flags: string[] = [];
  if (days === null) flags.push("Без даты");
  else if (Number.isNaN(days)) flags.push("Проверить дату");
  else if (days < 0) flags.push("Срок истёк");
  else if (days <= 7) flags.push("До 7 дней");
  else if (days <= 30) flags.push("8–30 дней");
  if (row.inStock <= 0) flags.push("Нет остатка");
  else if (row.inStock <= 10) flags.push("До 10 шт.");
  else if (row.inStock === 500) flags.push("Ровно 500 шт.");
  if (!(row.price > 0)) flags.push("Нет цены");
  if (!row.hasPicture) flags.push("Нет фото");
  if (!productBrand(row.brand)) flags.push("Нет бренда");
  if (!row.barcode) flags.push("Без GTIN");
  else if (!validGtin(row.barcode)) flags.push("Ошибка GTIN");
  return flags;
}

export default function ProductControl<T extends Row>({ products, headers, onEdit, refresh }: {
  products: T[]; headers: HeadersInit; onEdit: (product: T) => void; refresh: () => Promise<void>;
}) {
  const [filter, setFilter] = useState("Проверить для XML");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [stock, setStock] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);

  const [message, setMessage] = useState("");
  const [now, setNow] = useState(0);
  useEffect(() => {
    const update = () => startTransition(() => setNow(Date.now()));
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, []);
  const { rows, counts, expected } = useMemo(() => {
    const counts = new Map([["Все", products.length], ["Проверить для XML", 0], ["Срок истёк", 0],
      ["До 7 дней", 0], ["8–30 дней", 0], ["Нет фото", 0], ["Ошибка GTIN", 0]]);
    const expected = new Set<string>();
    const rows = products.map(product => {
      const flags = issues(product, now);
      if (saleStock(product, now) && product.hasPicture && product.category?.name) expected.add(product.id);
      else flags.unshift("Проверить для XML");
      for (const flag of flags) counts.set(flag, (counts.get(flag) ?? 0) + 1);
      return { product, flags };
    });
    return { rows, counts, expected };
  }, [products, now]);

  const needle = query.trim().toLowerCase();
  const chosen = new Set(selected);
  const shown = rows.filter(({ product, flags }) => preview ? chosen.has(product.id) :
    (filter === "Все" || flags.includes(filter)) &&
    [product.name, product.category?.name, product.brand, product.barcode, product.id]
      .some(value => value?.toLowerCase().includes(needle)));

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const expectedStock = Object.fromEntries(shown.map(({ product }) => [product.id, product.inStock]));
      const res = await fetch("/api/admin/products", {
        method: "PUT", headers, body: JSON.stringify({ ids: selected, bulkStock: Number(stock), expectedStock }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      setMessage("Обновлено товаров — " + result.updated);
      setStock("");
      setSelected([]);
      setPreview(false);

      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ошибка обновления");
    } finally { setBusy(false); }
  }

  const button = "rounded-xl border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50";
  if (!now) return <p className="p-4" role="status">Загрузка контроля товаров...</p>;
  return <section className="space-y-4 rounded-2xl bg-white p-4 sm:p-6">
    <h2 className="text-xl font-bold">Контроль товаров</h2>
    <p className="text-sm">Срок действует до конца дня по Москве. Прошедшая или ошибочная дата блокирует продажу.
      Пустая дата требует сверки для скоропортящихся товаров. Без фото товар остаётся на витрине и пропускается в обеих выгрузках.</p>
    <p className="text-sm text-text-gray">Предварительно подходят по данным карточек: {expected.size} из {products.length}. Итог с учётом фотографий — в проверке ниже.</p>
    <FeedControlPanel headers={headers} />
    {!preview && <>
      <div className="flex flex-wrap gap-2">{[...counts].map(([label, count]) =>
        <button key={label} aria-pressed={filter === label} className={button + " aria-pressed:bg-primary aria-pressed:text-white"}
          onClick={() => { setFilter(label); setSelected([]); }}>{label} · {count}</button>)}</div>
      <input type="search" value={query} onChange={e => { setQuery(e.target.value); setSelected([]); }}
        className="w-full rounded-xl border border-border p-3" placeholder="Товар, категория, бренд, GTIN или ID" />
    </>}
    <div className="flex flex-wrap items-center gap-2">
      {preview ? <>
        <strong>Новый остаток — {stock} шт. у каждого из {selected.length} товаров</strong>
        <button className={button} disabled={busy} onClick={() => setPreview(false)}>Назад</button>
        <button className={button + " bg-primary text-white"} disabled={busy} onClick={save}>Подтвердить изменение</button>
      </> : <>
        <button className={button} onClick={() => setSelected(selected.length === shown.length ? [] : shown.map(r => r.product.id))}>
          {selected.length && selected.length === shown.length ? "Снять выбор" : "Выбрать все"} · {shown.length}
        </button>
        <input type="number" min="0" placeholder="Остаток, шт." className="w-36 rounded-xl border border-border p-2"
          value={stock} onChange={e => setStock(e.target.value)} />
        <button className={button} disabled={busy || !selected.length || !/^\d+$/.test(stock) || Number(stock) > 2147483647}
          onClick={() => { setMessage(""); setPreview(true); }}>Предпросмотр · {selected.length}</button>
      </>}
    </div>
    <p role="status">{message}</p>
    <div className="max-h-[60vh] divide-y divide-border overflow-auto">
      {shown.map(({ product, flags }) => <div key={product.id} className="flex items-start gap-3 py-3 text-sm">
        {!preview && <input type="checkbox" className="mt-1 size-4 shrink-0" aria-label={product.name} checked={chosen.has(product.id)}
          onChange={e => setSelected(e.target.checked ? [...selected, product.id] : selected.filter(id => id !== product.id))} />}
        <div className="min-w-0 flex-1">
          <strong>{product.name}</strong>
          <p>{product.category?.name} · {product.inStock} {preview && "→ " + stock} шт. · {product.expirationDate || "Дата не указана"}</p>
          <p className={flags.includes("Проверить для XML") ? "text-danger" : "text-text-gray"}>{flags.join(" · ")}</p>
        </div>
        {!preview && <button className="font-semibold text-primary" onClick={() => onEdit(product)}>Изменить</button>}
      </div>)}
      {!shown.length && <p>Нет товаров по выбранным условиям</p>}
    </div>
  </section>;
}
