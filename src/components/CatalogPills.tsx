import Link from "next/link";

export default function CatalogPills({ params }: { params: Record<string, string | undefined> }) {
  const choices = [["", "Все товары"], ["stock", "В наличии"], ["sale", "Со скидкой"], ["new", "Новинки"]];
  return (
    <nav aria-label="Подборки каталога" className="mb-4 flex gap-2 overflow-auto pb-2">
      {choices.map(([value, name]) => {
        const query = new URLSearchParams();
        for (const [key, entry] of Object.entries(params)) if (typeof entry === "string" && key !== "collection" && key !== "page") query.set(key, entry);
        if (value) query.set("collection", value);
        const selected = (params.collection || "") === value;
        return <Link key={value} href={`?${query}`} aria-current={selected ? "true" : undefined} className={`shrink-0 rounded-full border border-border px-4 py-2 text-sm font-semibold ${selected ? "bg-primary text-white" : "bg-white text-text-dark hover:border-primary"}`}>{name}</Link>;
      })}
    </nav>
  );
}
