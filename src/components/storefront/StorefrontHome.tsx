"use client";

import { Fragment, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import StorefrontImage from "@/components/StorefrontImage";
import { StoryTileContent } from "@/components/NewsVisuals";
import { CategoryArt, getCategoryArtwork } from "./CategoryArt";

import type { Section, StorefrontSettings } from "@/lib/storefront-settings";

const button = "inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2 text-sm font-bold";

const heroObjects = [
  { file: "shirt.png", position: "left-[10%] top-[3%] h-[82%] w-[49%] -rotate-10" },
  { file: "headphones.png", position: "right-[8%] top-[9%] h-[80%] w-[47%] rotate-9" },
  { file: "chocolate.png", position: "bottom-[1%] left-[28%] h-[46%] w-[33%] -rotate-18" },
  { file: "candy.png", position: "bottom-[2%] right-[22%] h-[31%] w-[23%] rotate-12" },
];

type Product = React.ComponentProps<typeof ProductCard>;
type Category = { id: string; name: string; slug: string };
type Story = { id: string; title: string; slug: string; excerpt: string; content: string; type: string; image: string };
export type StorefrontData = {
  categories: Category[];
  recommendations: Product[];
  collections: { products: Product[]; name: string; slug: string }[];
  settings: StorefrontSettings;
  stories: Story[];
};

function Collection({ products, name, slug }: { products: Product[]; name: string; slug: string }) {
  const rail = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const pages = Array.from({ length: Math.ceil(products.length / 5) }, (_, index) => products.slice(index * 5, index * 5 + 5));

  function goTo(index: number) {
    const element = rail.current;
    if (!element || index < 0 || index >= pages.length) return;
    element.scrollTo({ left: index * element.clientWidth, behavior: "auto" });
    setPage(index);
  }

  return (
    <section aria-labelledby={`preview-collection-${slug}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id={`preview-collection-${slug}`} className="font-heading text-2xl font-extrabold md:text-3xl">{name}</h2>
        <a className="font-semibold text-primary" href={`/catalog/${slug}`}>В категорию →</a>
      </div>
      <div ref={rail} onScroll={(event) => {
        const element = event.currentTarget;
        if (element.clientWidth) setPage(Math.round(element.scrollLeft / element.clientWidth));
      }} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
        {pages.map((items, index) => (
          <div key={index} aria-label={`Подборка ${index + 1}`} className="grid w-full shrink-0 snap-start grid-cols-2 gap-3 md:grid-cols-5">
            {items.map(product => <ProductCard key={product.id} {...product} />)}
          </div>
        ))}
      </div>
      {pages.length > 1 && <div className="mt-4 flex items-center justify-end gap-3">
        <button className={`${button} border border-border bg-white disabled:opacity-40`} type="button" aria-label="Предыдущие товары" disabled={page === 0} onClick={() => goTo(page - 1)}>←</button>
        <span className="text-sm text-text-gray" aria-live="polite">{page + 1} / {pages.length}</span>
        <button className={`${button} border border-border bg-white disabled:opacity-40`} type="button" aria-label="Следующие товары" disabled={page === pages.length - 1} onClick={() => goTo(page + 1)}>→</button>
      </div>}
    </section>
  );
}

export default function StorefrontHome({ data }: { data: StorefrontData }) {
  const [expanded, setExpanded] = useState(false);
  const [storyIndex, setStoryIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const story = data.stories[storyIndex];
  const categoryCards = expanded ? data.categories : data.categories.slice(0, 3);

  const sections: Record<Section, React.ReactNode> = {
    stories: data.stories.length > 0 && <section aria-labelledby="preview-news">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="preview-news" className="font-heading text-2xl font-extrabold md:text-3xl">Новости магазина</h2>
            <a href={`/news`} className="shrink-0 text-sm font-semibold text-primary">Все новости →</a>
          </div>
          <div className="grid snap-x auto-cols-[44%] grid-flow-col gap-3 overflow-x-auto pb-2 sm:auto-cols-[28%] lg:auto-cols-[calc((100%-3.75rem)/6)]">
            {data.stories.map((item, index) => (
              <Link key={item.id} href={`/news/${item.slug}`} className="group snap-start overflow-hidden rounded-2xl border border-border bg-white text-left hover:border-primary" onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !dialog.current?.showModal) return;
                event.preventDefault();
                setStoryIndex(index);
                dialog.current.showModal();
              }}>
                <StoryTileContent title={item.title} image={item.image} />
              </Link>
            ))}
          </div>
        </section>,
    categories: <section aria-labelledby="preview-categories">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="preview-categories" className="font-heading text-2xl font-extrabold md:text-3xl">Категории товаров</h2>
            <button type="button" className="font-semibold text-primary" aria-expanded={expanded} aria-controls="preview-category-list" onClick={() => setExpanded(!expanded)}>
              {expanded ? "Свернуть" : "Все категории"} {expanded ? "↑" : "↓"}
            </button>
          </div>
          <div id="preview-category-list" className="grid gap-3 sm:grid-cols-3">
            {categoryCards.map((category) => {
              const { background, shapes } = getCategoryArtwork(category.slug);
              return (
                <a key={category.id} href={`/catalog/${category.slug}`} className={`group relative isolate flex min-h-32 flex-col items-start justify-between overflow-hidden rounded-3xl border border-white/60 p-4 shadow-sm outline-offset-2 hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary sm:min-h-44 sm:p-5 ${background}`}>
                  <span className="relative z-10 max-w-[52%] font-heading text-lg leading-tight font-extrabold group-hover:text-primary sm:text-xl">{category.name}</span>
                  <span aria-hidden="true" className="relative z-10 mt-2 grid size-8 place-items-center rounded-full bg-white/70 text-base font-semibold text-primary-dark">↗</span>
                  <span className="pointer-events-none absolute -right-1 bottom-0 h-[100%] w-[60%] origin-bottom-right transition-transform group-hover:scale-105 motion-reduce:transition-none">
                    <CategoryArt shapes={shapes} />
                  </span>
                </a>
              );
            })}
          </div>
        </section>,
    collections: data.collections.map(collection => <Collection key={collection.slug} {...collection} />),
    recommendations: data.recommendations.length > 0 && <section aria-labelledby="preview-recommend">
          <h2 id="preview-recommend" className="mb-4 font-heading text-2xl font-extrabold md:text-3xl">Мы рекомендуем</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {data.recommendations.map(product => <ProductCard key={product.id} {...product} />)}
          </div>
        </section>,
    information: <section aria-label="Доставка и опт" className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-3xl bg-blue-100 p-6 sm:p-8">
            <h2 className="font-heading text-2xl font-extrabold">Доставка по России</h2>
            <p className="my-3 text-text-gray">{data.settings.delivery}</p>
            <a className="font-semibold text-primary-dark" href={`/delivery`}>Условия доставки →</a>
          </div>
          <div className="rounded-3xl bg-amber-100 p-6 sm:p-8">
            <h2 className="font-heading text-2xl font-extrabold">Поставки для бизнеса</h2>
            <p className="my-3 text-text-gray">{data.settings.wholesale}</p>
            <a className="font-semibold text-primary-dark" href={`/wholesale#wholesale-request`}>Запросить условия →</a>
          </div>
        </section>,
  };

  return (
    <>
      <main className="mx-auto max-w-7xl space-y-9 px-4 py-6 sm:space-y-12 sm:px-7 sm:py-9">
        <section className="grid overflow-hidden rounded-3xl bg-primary-dark text-white md:grid-cols-[1.05fr_1fr]">
          <div className="px-6 pt-8 pb-4 sm:px-10 sm:py-12">
            <h1 className="max-w-xl font-heading text-4xl leading-[1.08] font-extrabold tracking-tight sm:text-5xl lg:text-6xl">{data.settings.title}</h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-blue-100 sm:text-lg">{data.settings.intro}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <a className={`${button} bg-white text-primary-dark hover:bg-blue-50`} href={`/catalog`}>В каталог →</a>
              <a className={`${button} bg-accent text-text-dark hover:bg-amber-300`} href={`/wholesale`}>Купить оптом</a>
            </div>
          </div>
          <div aria-hidden="true" className="pointer-events-none relative mx-auto min-h-49 w-full max-w-xl overflow-hidden md:my-auto md:h-[min(27vw,350px)]">
            <div className="absolute inset-x-[11%] inset-y-[10%] rounded-[50%] bg-blue-400/25 blur-2xl" />
            <div className="absolute right-[11%] bottom-[10%] left-[13%] h-[17%] rounded-[50%] bg-slate-950/28 blur-md" />
            {heroObjects.map(({ file, position }) => (
              <span key={file} className={`absolute ${position}`}>
                <Image src={`/storefront-preview/${file}`} alt="" fill unoptimized className="object-contain drop-shadow-xl" />
              </span>
            ))}
          </div>
        </section>

        {data.settings.sections.map(({ id, visible }) => visible && <Fragment key={id}>{sections[id]}</Fragment>)}
      </main>
      <dialog ref={dialog} onKeyDown={event => {
        if (event.key === "ArrowLeft" && storyIndex > 0) setStoryIndex(storyIndex - 1);
        if (event.key === "ArrowRight" && storyIndex < data.stories.length - 1) setStoryIndex(storyIndex + 1);
      }} aria-labelledby="preview-story-title" className="fixed inset-0 m-auto max-h-none h-dvh w-full max-w-none overflow-hidden bg-white text-text-dark backdrop:bg-slate-950/65 sm:h-auto sm:max-h-[85dvh] sm:max-w-2xl sm:rounded-3xl">
        {story && <div className="flex h-full flex-col sm:max-h-[85dvh]">
          <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2 sm:px-6">
            <span className="text-sm font-semibold text-text-gray">Новость {storyIndex + 1} из {data.stories.length}</span>
            <button type="button" className={`${button} bg-bg-light`} onClick={() => dialog.current?.close()}>Закрыть</button>
          </div>
          <article key={story.id} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="relative aspect-video overflow-hidden rounded-2xl bg-bg-light"><StorefrontImage src={story.image} alt="" className="object-cover" /></div>
            <h2 id="preview-story-title" className="mt-4 font-heading text-2xl leading-tight font-extrabold sm:text-3xl">{story.title}</h2>
            <p className="mt-3 whitespace-pre-line leading-relaxed text-text-gray">{story.content || story.excerpt}</p>
          </article>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border p-3 sm:px-6">
            <button type="button" aria-label="Предыдущая новость" disabled={storyIndex === 0} className={`${button} bg-bg-light disabled:opacity-40`} onClick={() => setStoryIndex(storyIndex - 1)}>←</button>
            <Link className={`${button} bg-primary text-white`} href={`/news/${story.slug}`} onClick={() => dialog.current?.close()}>Читать полностью</Link>
            <button type="button" aria-label="Следующая новость" disabled={storyIndex === data.stories.length - 1} className={`${button} bg-bg-light disabled:opacity-40`} onClick={() => setStoryIndex(storyIndex + 1)}>→</button>
          </div>
        </div>}
      </dialog>
    </>
  );
}
