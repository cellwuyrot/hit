"use client";

import { useState } from "react";
import type { FeedReport } from "@/lib/feed-report";

async function inspectPublished(report: FeedReport) {
  const url = "/" + (report.channel === "merchant" ? "merchant" : "yandex") + "-feed.xml";
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(url + ": HTTP " + response.status);
  if (!/^(?:application|text)\/xml\b/i.test(response.headers.get("content-type") || "")) throw new Error(url + ": ответ не является XML");
  const doc = new DOMParser().parseFromString(await response.text(), "application/xml");
  if (doc.querySelector("parsererror") || doc.documentElement.tagName !== (report.channel === "yandex" ? "yml_catalog" : "rss")) {
    throw new Error(url + ": ошибка XML");
  }
  const date = report.channel === "yandex" ? doc.documentElement.getAttribute("date") : doc.querySelector("lastBuildDate")?.textContent;
  const age = Date.now() - Date.parse(date || "");
  if (!Number.isFinite(age) || age < -300_000 || age >= 86400_000) throw new Error(url + ": проверьте дату выгрузки");
  const ids = report.channel === "yandex"
    ? Array.from(doc.getElementsByTagName("offer"), node => node.getAttribute("id") || "")
    : Array.from(doc.getElementsByTagNameNS("http://base.google.com/ns/1.0", "id"), node => node.textContent || "");
  const unique = new Set(ids);
  const expected = new Set(report.products.filter(product => product.included).map(product => product.id));
  const missing = [...expected].filter(id => !unique.has(id)).length;
  const extra = [...unique].filter(id => !expected.has(id)).length;
  const duplicate = ids.length - unique.size;
  if (missing || extra || duplicate) throw new Error(url + ": пропущено " + missing + ", лишних " + extra + ", дублей " + duplicate + ". Обновите проверку после изменений каталога.");
  return ids.length + " товаров · " + new Date(date!).toLocaleString("ru-RU") + " · пропущено " + missing + ", лишних " + extra + ", дублей " + duplicate;
}

function download(report: FeedReport) {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = report.channel + "-feed-report.json"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function FeedControlPanel({ headers }: { headers: HeadersInit }) {
  const [reports, setReports] = useState<FeedReport[]>([]);
  const [published, setPublished] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  async function check() {
    setBusy(true); setError(""); setPublished([]); setReports([]); setLimit(50);
    try {
      const response = await fetch("/api/admin/feeds", { headers, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось проверить выгрузки");
      const feeds: FeedReport[] = data.feeds;
      setReports(feeds);
      const result = await Promise.allSettled(feeds.map(inspectPublished));
      setPublished(result.map(item => item.status === "fulfilled" ? item.value : "Ошибка: " + String(item.reason)));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ошибка проверки"); }
    finally { setBusy(false); }
  }
  const button = "rounded-xl border border-border bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50";
  return <section aria-label="Проверка товарных выгрузок" className="space-y-3 rounded-xl bg-bg-light p-4 text-sm">
    <h3 className="font-bold">Яндекс и Google: проверка выгрузок</h3>
    <p>Проверяются реальные изображения и XML. Для Google используется порог 500 × 500 px. Первый запуск может занять несколько минут; повторные проверки фото используют кэш до 15 минут.</p>
    <button className={button} disabled={busy} onClick={check}>{busy ? "Проверяем фотографии и XML..." : "Проверить обе выгрузки"}</button>
    {error && <p role="alert" className="text-danger">{error}</p>}
    {reports.map((report, index) => {
      const needle = query.toLocaleLowerCase("ru").trim();
      const problems = report.products.filter(product => (!product.included || product.warnings.length > 0) &&
        [product.id, product.name, product.category, ...product.reasons.map(reason => reason.message), ...product.warnings.map(reason => reason.message)]
          .join(" ").toLocaleLowerCase("ru").includes(needle));
      return <div key={report.channel} className="space-y-2 rounded-xl border border-border bg-white p-3">
        <h4 className="font-bold">{report.channel === "merchant" ? "Google Merchant" : "Яндекс Товары"}</h4>
        <p>Включено {report.included} из {report.total} · исключено {report.excluded}</p>
        <p>Проверка: {new Date(report.generatedAt).toLocaleString("ru-RU")}</p>
        <p><a href={"/" + report.channel + "-feed.xml"} target="_blank" rel="noopener" className="text-primary underline">Открыть XML</a></p>
        <p role={published[index]?.startsWith("Ошибка:") ? "alert" : "status"} className={published[index]?.startsWith("Ошибка:") ? "text-danger" : ""}>{published[index] || "Проверяем опубликованный адрес..."}</p>
        <button className={button} onClick={() => download(report)}>Скачать отчёт {report.channel === "merchant" ? "Google" : "Яндекс"}</button>
        {!!report.reasons.length && <ul className="list-inside list-disc">{report.reasons.map(reason => <li key={reason.code}>{reason.label}: {reason.count}</li>)}</ul>}
        <details><summary className="cursor-pointer font-semibold">Товары с замечаниями · {problems.length}</summary>
          <p className="my-2 text-text-gray">Предупреждения о бренде и GTIN требуют сверки; они сами по себе не исключают товар. Неподходящее основное фото заменяется подходящим дополнительным.</p>
          <input aria-label={"Поиск замечаний " + report.channel} type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(50); }}
            className="mb-2 w-full rounded-lg border border-border p-2" placeholder="Название, ID, категория или причина" />
          <div className="max-h-96 divide-y divide-border overflow-auto">{problems.slice(0, limit).map(product => <div key={product.id} className="space-y-1 py-2">
            <strong>{product.name || product.id}</strong><p>{product.category} · {product.id}</p>
            <p className={product.included ? "text-text-gray" : "text-danger"}>{product.included ? "Включён с предупреждениями" : "Исключён"}</p>
            {product.reasons.map(reason => <p key={reason.code}>{reason.message}</p>)}
            {product.warnings.map((reason, i) => <p key={reason.code + i} className="text-text-gray">{reason.message}</p>)}
          </div>)}</div>
          {problems.length > limit && <button className={button} onClick={() => setLimit(value => value + 50)}>Показать ещё 50</button>}
        </details>
      </div>;
    })}
  </section>;
}
