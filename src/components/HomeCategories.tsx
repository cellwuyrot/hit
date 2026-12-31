"use client";

import Link from "next/link";
import { CategoryArt, getCategoryArtwork } from "./storefront/CategoryArt";

type Category = { id: string; name: string; slug: string };

export default function HomeCategories({ categories }: { categories: Category[] }) {
  const shown = categories.slice(0, 3);
  return <div>
    <div className="home-category-grid grid grid-cols-3 gap-2 sm:gap-4">
      {shown.map(category => {
        const art = getCategoryArtwork(category.slug);
        return <Link key={category.id} href={"/catalog/" + encodeURIComponent(category.slug)} className={"home-category-card group relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border p-2 sm:p-4 " + art.background}>
          <span className="home-category-art pointer-events-none relative block h-16 sm:h-28"><CategoryArt shapes={art.shapes} /></span>
          <span className="relative z-10 mt-1 break-words font-heading text-xs leading-snug font-bold sm:text-lg">{category.name}</span>
          <span className="relative z-10 mt-auto pt-2 text-xs font-semibold text-primary-dark sm:text-sm">Смотреть <span aria-hidden="true">↗</span></span>
        </Link>;
      })}
    </div>
  </div>;
}
