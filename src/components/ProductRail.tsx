"use client";

import { Children, useEffect, useId, useRef, useState, type ReactNode } from "react";

export default function ProductRail({ children, label }: { children: ReactNode; label: string }) {
  const rail = useRef<HTMLDivElement>(null);
  const id = useId();
  const [position, setPosition] = useState({ previous: false, next: false });

  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    const update = () => {
      const previous = element.scrollLeft > 2;
      const next = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
      setPosition(current => current.previous === previous && current.next === next ? current : { previous, next });
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    update();
    return () => { observer.disconnect(); element.removeEventListener("scroll", update); };
  }, [children]);

  function move(direction: number) {
    const element = rail.current;
    if (!element) return;
    const first = element.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
    const step = first ? first.offsetWidth + gap : element.clientWidth;
    const visible = Math.max(1, Math.floor((element.clientWidth + gap + 2) / step));
    element.scrollBy({ left: direction * step * visible, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  return <div className="product-rail" role="region" aria-label={label}>
    <div ref={rail} id={id} className="product-rail-track" role="list" tabIndex={0} aria-label={label + ": товары"}
      onKeyDown={event => {
        if (event.target !== event.currentTarget || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "Home" || event.key === "End") rail.current?.scrollTo({ left: event.key === "Home" ? 0 : rail.current.scrollWidth, behavior: "instant" });
        else move(event.key === "ArrowRight" ? 1 : -1);
      }}>
      {Children.map(children, child => child && <div className="product-rail-item" role="listitem">{child}</div>)}
    </div>
    <div className={"mt-2 flex min-h-11 justify-end gap-2 " + (!position.previous && !position.next ? "invisible" : "")}>
      <button type="button" aria-label="Предыдущие товары" aria-controls={id} disabled={!position.previous} onClick={() => move(-1)} className="grid size-11 place-items-center rounded-full border border-border bg-white text-primary disabled:opacity-35">←</button>
      <button type="button" aria-label="Следующие товары" aria-controls={id} disabled={!position.next} onClick={() => move(1)} className="grid size-11 place-items-center rounded-full border border-border bg-white text-primary disabled:opacity-35">→</button>
    </div>
  </div>;
}
