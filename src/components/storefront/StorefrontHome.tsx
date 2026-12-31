"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import ProductRail from "@/components/ProductRail";
import HomeCategories from "@/components/HomeCategories";
import StorefrontHeroArt from "@/components/StorefrontHeroArt";
import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import StorefrontImage from "@/components/StorefrontImage";
import { NewsBody, StoryTileContent } from "@/components/NewsVisuals";

import type { Section, StorefrontSettings } from "@/lib/storefront-settings";

const button = "inline-flex min-h-11 items-center justify-center rounded-full px-3 py-2 sm:px-5 text-sm font-bold";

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
  return <section aria-labelledby={"preview-collection-" + slug}>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 id={"preview-collection-" + slug} className="font-heading text-xl font-extrabold md:text-3xl">{name}</h2>
      <Link className="min-h-11 content-center text-sm font-semibold text-primary" href={"/catalog/" + encodeURIComponent(slug)}>В категорию →</Link>
    </div>
    <ProductRail label={name}>{products.map(product => <ProductCard key={product.id} {...product} />)}</ProductRail>
  </section>;
}

export default function StorefrontHome({ data }: { data: StorefrontData }) {
  const [storyOpen, setStoryOpen] = useState(false);
  const storyTrigger = useRef<HTMLAnchorElement | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [storyIndex, setStoryIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const story = data.stories[storyIndex];
  useEffect(() => {
    if (!storyOpen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [storyOpen]);

  const sections: Record<Section, React.ReactNode> = {
    stories: data.stories.length > 0 && <section aria-labelledby="preview-news">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="preview-news" className="font-heading text-2xl font-extrabold md:text-3xl">Новости магазина</h2>
            <Link href="/news" className="shrink-0 text-sm font-semibold text-primary">Все новости →</Link>
          </div>
          <div className="grid snap-x auto-cols-[44%] grid-flow-col gap-3 overflow-x-auto pb-2 sm:auto-cols-[28%] lg:auto-cols-[calc((100%-3.75rem)/6)]">
            {data.stories.map((item, index) => (
              <Link key={item.id} href={`/news/${item.slug}`} className="story-tile group snap-start overflow-hidden rounded-2xl border border-border bg-white text-left hover:border-primary" onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !dialog.current?.showModal) return;
                event.preventDefault();
                storyTrigger.current = event.currentTarget;
                setStoryOpen(true);
                setStoryIndex(index);
                dialog.current.showModal();
              }}>
                <StoryTileContent title={item.title} image={item.image} />
              </Link>
            ))}
          </div>
        </section>,
    categories: <section aria-labelledby="preview-categories">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="preview-categories" className="font-heading text-xl font-extrabold md:text-3xl">Категории товаров</h2>
            <Link href="/catalog" className="min-h-11 content-center text-sm font-semibold text-primary">Весь каталог →</Link>
          </div>
          <HomeCategories categories={data.categories} />
        </section>,
    collections: data.collections.map(collection => <Collection key={collection.slug} {...collection} />),
    recommendations: data.recommendations.length > 0 && <section aria-labelledby="preview-recommend">
          <h2 id="preview-recommend" className="mb-4 font-heading text-2xl font-extrabold md:text-3xl">Мы рекомендуем</h2>
          <ProductRail label="Мы рекомендуем">
            {data.recommendations.map(product => <ProductCard key={product.id} {...product} />)}
          </ProductRail>
        </section>,
    information: <section aria-label="Доставка и опт" className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-3xl bg-blue-100 p-6 sm:p-8">
            <h2 className="font-heading text-2xl font-extrabold">Доставка по России</h2>
            <p className="my-3 text-text-gray">{data.settings.delivery}</p>
            <Link className="font-semibold text-primary-dark" href="/delivery">Условия доставки →</Link>
          </div>
          <div className="rounded-3xl bg-amber-100 p-6 sm:p-8">
            <h2 className="font-heading text-2xl font-extrabold">Поставки для бизнеса</h2>
            <p className="my-3 text-text-gray">{data.settings.wholesale}</p>
            <Link className="font-semibold text-primary-dark" href="/wholesale#wholesale-request">Запросить условия →</Link>
          </div>
        </section>,
  };

  return (
    <>
      <main className="mx-auto w-full min-w-0 max-w-7xl space-y-5 px-3 py-3 sm:space-y-10 sm:px-7 sm:py-6">
        <section aria-label="Предложение магазина" className="relative isolate min-h-38 overflow-hidden rounded-3xl bg-primary-dark text-white">
          <div className="relative z-10 max-w-[70%] px-4 py-4 sm:max-w-[62%] sm:px-10 sm:py-10">
            <h1 className="max-w-xl font-heading text-2xl leading-[1.08] font-extrabold tracking-tight sm:text-5xl lg:text-6xl">{data.settings.title}</h1>
            <p className="mt-4 hidden max-w-md text-base sm:block leading-relaxed text-blue-100 sm:text-lg">{data.settings.intro}</p>
            <div className="mt-3 flex flex-wrap gap-2 sm:mt-6">
              <Link className={`${button} bg-white text-primary-dark hover:bg-blue-50`} href="/catalog">В каталог →</Link>
              <Link className={`${button} bg-accent text-text-dark hover:bg-amber-300`} href="/wholesale"><span className="sm:hidden">Оптом</span><span className="hidden sm:inline">Купить оптом</span></Link>
            </div>
          </div>
          <StorefrontHeroArt />
        </section>

        {data.settings.sections.map(({ id, visible }) => visible && <Fragment key={id}>{sections[id]}</Fragment>)}
      </main>
      <dialog ref={dialog} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }} onClose={() => { setStoryOpen(false); storyTrigger.current?.focus(); }} onTouchStart={event => {
        const point = event.touches[0]; touch.current = { x: point.clientX, y: point.clientY };
      }} onTouchEnd={event => {
        const origin = touch.current; touch.current = null;
        const point = event.changedTouches[0];
        if (!origin || !point || Math.abs(point.clientX - origin.x) < 60 || Math.abs(point.clientY - origin.y) > 45) return;
        setStoryIndex(index => Math.max(0, Math.min(data.stories.length - 1, index + (point.clientX < origin.x ? 1 : -1))));
      }} onKeyDown={event => {
        if (event.key === "ArrowLeft" && storyIndex > 0) setStoryIndex(storyIndex - 1);
        if (event.key === "ArrowRight" && storyIndex < data.stories.length - 1) setStoryIndex(storyIndex + 1);
      }} aria-labelledby="preview-story-title" className="fixed inset-0 m-auto max-h-none h-dvh w-full max-w-none overflow-hidden bg-white text-text-dark backdrop:bg-slate-950/65 sm:h-auto sm:max-h-[85dvh] sm:max-w-2xl sm:rounded-3xl">
        {story && <div className="flex h-full flex-col sm:max-h-[85dvh]">
          <div role="progressbar" aria-label="Просмотр новостей" aria-valuemin={1} aria-valuemax={data.stories.length} aria-valuenow={storyIndex + 1} className="flex shrink-0 gap-1 px-4 pt-3">
            {data.stories.map((item, index) => <span key={item.id} className={"h-1 flex-1 rounded-full " + (index <= storyIndex ? "bg-primary" : "bg-border")} />)}
          </div>
          <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2 sm:px-6">
            <span className="text-sm font-semibold text-text-gray">Новость {storyIndex + 1} из {data.stories.length}</span>
            <button type="button" className={`${button} bg-bg-light`} onClick={() => dialog.current?.close()}>Закрыть</button>
          </div>
          <article key={story.id} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="relative aspect-video overflow-hidden rounded-2xl bg-bg-light"><StorefrontImage src={story.image} alt="" className="object-cover" /></div>
            <h2 id="preview-story-title" className="mt-4 font-heading text-2xl leading-tight font-extrabold sm:text-3xl">{story.title}</h2>
            <div className="mt-3"><NewsBody content={story.content || story.excerpt} compact /></div>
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
