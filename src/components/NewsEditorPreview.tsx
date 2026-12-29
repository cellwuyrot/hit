"use client";

import { useState } from "react";
import StorefrontImage from "./StorefrontImage";
import { NewsBody, StoryTileContent } from "./NewsVisuals";
import { newsPlainText } from "@/lib/sanitizeRichText";

const views = { card: "Карточка", story: "Сториз", article: "Статья" } as const;
type View = keyof typeof views;

export default function NewsEditorPreview({ draft }: {
  draft: { title: string; image: string; excerpt: string; content: string; type: string; published: boolean };
}) {
  const [view, setView] = useState<View>("card");
  const title = draft.title.trim() || "Заголовок новости";
  const image = draft.image.trim();
  const cover = /^(\/(?!\/)|https?:\/\/[^/\s])/i.test(image) && !image.includes("\\") ? image : "";

  return (
    <aside className="self-start space-y-4 rounded-xl border border-border bg-bg-white p-4 xl:sticky xl:top-24" aria-label="Предпросмотр новости">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-lg font-extrabold">Предпросмотр</h3>
        <span className="text-xs font-semibold text-text-gray">{draft.published ? "Для публикации" : "Черновик"}</span>
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Вид предпросмотра">
        {(Object.keys(views) as View[]).map(id => (
          <button key={id} type="button" className={`min-h-10 rounded-lg px-3 text-sm font-medium ${id === view ? "bg-primary text-white" : "bg-bg-light text-text-dark"}`}
            aria-pressed={id === view} onClick={() => setView(id)}>{views[id]}</button>
        ))}
      </div>
      {image && !cover && <p className="text-sm text-danger">Укажите полный URL или путь к изображению от корня сайта.</p>}
      {view === "card" && (
        <div className="flex gap-3 rounded-xl border border-border p-3">
          {cover && <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-bg-light">
            <StorefrontImage src={cover} alt="" className="object-cover" />
          </div>}
          <div className="min-w-0">
            <span className="inline-block rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{draft.type === "delivery" ? "Поставка" : "Статья"}</span>
            <p className="mt-1 line-clamp-2 font-bold">{title}</p>
            {draft.excerpt && <p className="mt-1 line-clamp-2 text-sm text-text-gray">{draft.excerpt}</p>}
          </div>
        </div>
      )}
      {view === "story" && (
        <>
          <div className="max-w-48 overflow-hidden rounded-2xl border border-border">
            <StoryTileContent title={title} image={cover} />
          </div>
          <div className="rounded-xl border border-border p-3">
            {cover && <div className="relative aspect-video overflow-hidden rounded-lg bg-bg-light">
              <StorefrontImage src={cover} alt="" className="object-cover" />
            </div>}
            <p className="my-2 text-lg font-bold">{title}</p>
            <p className="whitespace-pre-line break-words text-sm text-text-gray">{newsPlainText(draft.content || draft.excerpt)}</p>
          </div>
          {!cover && <p className="text-xs text-text-gray">Для показа в сториз нужна обложка.</p>}
        </>
      )}
      {view === "article" && (
        <article className="rounded-xl border border-border p-3">
          {cover && <div className="relative mb-3 h-44 overflow-hidden rounded-lg bg-bg-light">
            <StorefrontImage src={cover} alt={title} className="object-cover" />
          </div>}
          <p className="mb-2 break-words font-heading text-xl font-extrabold">{title}</p>
          <NewsBody content={draft.content || "Полный текст новости"} />
        </article>
      )}
    </aside>
  );
}
