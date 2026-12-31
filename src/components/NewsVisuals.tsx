import StorefrontImage from "./StorefrontImage";
import { sanitizeRichText } from "@/lib/sanitizeRichText";

export function StoryTileContent({ title, image }: { title: string; image: string }) {
  return (
    <>
      <span className="relative block aspect-[4/3] bg-blue-50">
        {image ? <StorefrontImage src={image} alt="" sizes="(max-width: 767px) 44vw, (max-width: 1023px) 28vw, 200px" className="object-cover" /> : (
          <span className="absolute inset-0 grid place-items-center text-xs text-text-gray">Нет обложки</span>
        )}
      </span>
      <span className="block min-h-16 p-3">
        <span className="line-clamp-2 text-sm leading-snug font-bold group-hover:text-primary">{title}</span>
      </span>
    </>
  );
}

export function NewsBody({ content, compact = false }: { content: string; compact?: boolean }) {
  if (!/<\/?[a-z][^>]*>/i.test(content)) {
    const text = compact ? content.trim().replace(/(?:\r?\n[\t ]*){3,}/g, "\n\n") : content;
    return <div className="whitespace-pre-line break-words leading-relaxed text-text-dark">{text}</div>;
  }
  const html = sanitizeRichText(content);
  const formatted = compact
    ? html.replace(/<p>(?:\s|&nbsp;|\u00a0|<br>)*<\/p>/gi, "").replace(/(?:<br>\s*){3,}/gi, "<br><br>")
    : html;
  return (
    <div
      className={`news-body ${compact ? "news-body-compact" : ""}`}
      dangerouslySetInnerHTML={{ __html: formatted }}
    />
  );
}
