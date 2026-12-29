import StorefrontImage from "./StorefrontImage";
import { sanitizeRichText } from "@/lib/sanitizeRichText";

export function StoryTileContent({ title, image }: { title: string; image: string }) {
  return (
    <>
      <span className="relative block aspect-[4/3] bg-blue-50">
        {image ? <StorefrontImage src={image} alt="" className="object-cover" /> : (
          <span className="absolute inset-0 grid place-items-center text-xs text-text-gray">Нет обложки</span>
        )}
      </span>
      <span className="block min-h-16 p-3">
        <span className="line-clamp-2 text-sm leading-snug font-bold group-hover:text-primary">{title}</span>
      </span>
    </>
  );
}

export function NewsBody({ content }: { content: string }) {
  if (!/<\/?[a-z][^>]*>/i.test(content)) {
    return <div className="whitespace-pre-line break-words leading-relaxed text-text-dark">{content}</div>;
  }
  return (
    <div
      className="prose prose-sm max-w-none break-words text-text-dark
        [&_a]:text-primary [&_a]:underline [&_a:hover]:text-primary-dark
        [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5
        [&_p]:mb-3 [&_li]:mb-1 [&_h2]:mt-6 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold
        [&_h3]:mt-4 [&_h3]:font-bold [&_img]:h-auto [&_img]:max-w-full
        [&_pre]:overflow-x-auto [&_strong]:font-bold [&_em]:italic"
      dangerouslySetInnerHTML={{ __html: sanitizeRichText(content) }}
    />
  );
}
