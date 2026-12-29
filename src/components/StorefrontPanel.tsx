"use client";

import { useEffect, useState } from "react";
import { storefrontSections, type StorefrontSettings } from "@/lib/storefront-settings";

type Option = { id: string; name: string };
type EditorData = { settings: StorefrontSettings; categories: Option[]; products: Option[]; stories: Option[]; previewAvailable: boolean };
const input = "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm";
const secondary = "rounded-lg border border-border bg-bg-light px-3 py-2 text-sm font-medium disabled:opacity-40";

function moved<T>(items: T[], index: number, step: number) {
  const target = index + step;
  if (target < 0 || target >= items.length) return items;
  const copy = [...items];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}

function Picker({ label, options, value, limit, onChange, hint }: {
  label: string; options: Option[]; value: string[]; limit: number; onChange: (value: string[]) => void; hint: string;
}) {
  const [query, setQuery] = useState("");
  const matches = options.filter(item => !value.includes(item.id) && item.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 40);
  return (
    <fieldset className="space-y-2 rounded-xl border border-border p-4">
      <legend className="px-1 font-semibold">{label}</legend>
      <p className="text-sm text-text-gray">{hint}</p>
      {value.map((id, index) => (
        <div key={id} className="flex items-center gap-1">
          <span className="min-w-0 flex-1 text-sm">{options.find(item => item.id === id)?.name || "Запись недоступна"}</span>
          <button type="button" className={secondary} aria-label={`Выше, позиция ${index + 1}`} disabled={index === 0} onClick={() => onChange(moved(value, index, -1))}>↑</button>
          <button type="button" className={secondary} aria-label={`Ниже, позиция ${index + 1}`} disabled={index === value.length - 1} onClick={() => onChange(moved(value, index, 1))}>↓</button>
          <button type="button" className={secondary} onClick={() => onChange(value.filter(item => item !== id))}>Убрать</button>
        </div>
      ))}
      {value.length < limit && <>
        {options.length > 40 && <input className={input} value={query} onChange={event => setQuery(event.target.value)} aria-label={`Поиск: ${label}`} placeholder="Поиск по названию" />}
        <select className={input} value="" aria-label={`Добавить: ${label}`} onChange={event => {
          if (event.target.value) onChange([...value, event.target.value]);
        }}>
          <option value="">{matches.length ? "Выберите запись" : "Нет доступных записей"}</option>
          {matches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </>}
    </fieldset>
  );
}

export default function StorefrontPanel({ token }: { token: string }) {
  const [data, setData] = useState<EditorData | null>(null);
  const [draft, setDraft] = useState<StorefrontSettings | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/storefront", {
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error("Не удалось загрузить настройки главной.");
      const loaded: EditorData = await response.json();
      if (controller.signal.aborted) return;
      setData(loaded);
      setDraft(loaded.settings);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Не удалось загрузить настройки главной.");
    });
    return () => controller.abort();
  }, [token]);

  if (!data || !draft) return error ? <p role="alert">{error}</p> : <p role="status">Загружаем настройки главной…</p>;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !draft) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/storefront", {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!response.ok) throw new Error("Не удалось сохранить настройки главной.");
      setDraft(await response.json());
      setMessage("Настройки сохранены.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Ошибка сохранения.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-xl border border-border bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-2xl font-extrabold">Главная страница</h2>
        {data.previewAvailable && <a className="text-sm font-semibold text-primary" href="/storefront-preview" target="_blank" rel="noopener noreferrer">Открыть предпросмотр ↗</a>}
      </div>
      <p className="text-sm text-text-gray">Настройки для нового макета главной.</p>
      <fieldset disabled={saving} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          {([
            ["title", "Заголовок первого экрана", 100], ["intro", "Текст первого экрана", 400],
            ["delivery", "Текст о доставке", 500], ["wholesale", "Текст об опте", 500],
            ["wholesaleTitle", "Заголовок оптовой витрины", 100], ["wholesaleIntro", "Текст оптовой витрины", 400],
          ] as const).map(([field, label, max]) => (
            <label key={field} className="space-y-1 text-sm font-semibold">
              <span>{label}</span>
              <textarea className={input} rows={field === "title" || field === "wholesaleTitle" ? 1 : 2} maxLength={max} required value={draft[field]}
                onChange={event => setDraft({ ...draft, [field]: event.target.value })} />
            </label>
          ))}
        </div>
        <fieldset className="space-y-2 rounded-xl border border-border p-4">
          <legend className="px-1 font-semibold">Порядок и видимость блоков</legend>
          {draft.sections.map((section, index) => (
            <div key={section.id} className="flex items-center gap-2">
              <label className="flex flex-1 items-center gap-2 text-sm">
                <input type="checkbox" checked={section.visible} onChange={event => setDraft({
                  ...draft, sections: draft.sections.map(item => item.id === section.id ? { ...item, visible: event.target.checked } : item),
                })} />
                {storefrontSections[section.id]}
              </label>
              <button type="button" className={secondary} aria-label={`${storefrontSections[section.id]} выше`} disabled={index === 0} onClick={() => setDraft({ ...draft, sections: moved(draft.sections, index, -1) })}>↑</button>
              <button type="button" className={secondary} aria-label={`${storefrontSections[section.id]} ниже`} disabled={index === draft.sections.length - 1} onClick={() => setDraft({ ...draft, sections: moved(draft.sections, index, 1) })}>↓</button>
            </div>
          ))}
        </fieldset>
        <div className="grid gap-3 lg:grid-cols-2">
          <Picker label="Резервные категории" options={data.categories} value={draft.fallbackCategories} limit={3}
            hint="До трёх категорий, чтобы дополнить топ, если за 30 дней было мало посещений."
            onChange={fallbackCategories => setDraft({ ...draft, fallbackCategories })} />
          <Picker label="Мы рекомендуем" options={data.products} value={draft.recommendationIds} limit={5}
            hint="До пяти товаров в указанном порядке. Без ручного выбора используются товары с отметкой «Популярный»."
            onChange={recommendationIds => setDraft({ ...draft, recommendationIds })} />
          <Picker label="Новости для сториз" options={data.stories} value={draft.storyIds} limit={10}
            hint="Опубликованные новости с обложкой. Если список пуст, показываются шесть свежих публикаций."
            onChange={storyIds => setDraft({ ...draft, storyIds })} />
          <fieldset className="space-y-2 rounded-xl border border-border p-4">
            <legend className="px-1 font-semibold">Товарные подборки</legend>
            <p className="text-sm text-text-gray">До шести категорий. По пять товаров на страницу подборки.</p>
            {draft.collections.map((entry, index) => (
              <div key={entry.categoryId} className="space-y-1">
                <label className="block text-sm font-medium">
                  {data.categories.find(category => category.id === entry.categoryId)?.name || "Категория недоступна"}
                  <input className={input} maxLength={100} value={entry.title} placeholder="Заголовок подборки" onChange={event => setDraft({
                    ...draft, collections: draft.collections.map(item => item.categoryId === entry.categoryId ? { ...item, title: event.target.value } : item),
                  })} />
                </label>
                <div className="flex gap-1">
                  <button type="button" className={secondary} aria-label={`Подборка ${index + 1} выше`} disabled={index === 0} onClick={() => setDraft({ ...draft, collections: moved(draft.collections, index, -1) })}>↑</button>
                  <button type="button" className={secondary} aria-label={`Подборка ${index + 1} ниже`} disabled={index === draft.collections.length - 1} onClick={() => setDraft({ ...draft, collections: moved(draft.collections, index, 1) })}>↓</button>
                  <button type="button" className={secondary} onClick={() => setDraft({ ...draft, collections: draft.collections.filter(item => item.categoryId !== entry.categoryId) })}>Убрать</button>
                </div>
              </div>
            ))}
            {draft.collections.length < 6 && <select className={input} value="" aria-label="Добавить подборку" onChange={event => {
              if (event.target.value) setDraft({ ...draft, collections: [...draft.collections, { categoryId: event.target.value, title: "" }] });
            }}>
              <option value="">Добавить категорию</option>
              {data.categories.filter(category => !draft.collections.some(item => item.categoryId === category.id)).map(category => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>}
          </fieldset>
        </div>
        <button type="submit" className="rounded-lg bg-primary px-4 py-2 font-semibold text-white">{saving ? "Сохраняем…" : "Сохранить главную"}</button>
      </fieldset>
      {message && <p role="status" className="text-sm text-success">{message}</p>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>
  );
}
