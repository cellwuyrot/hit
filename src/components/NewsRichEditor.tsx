"use client";

import { useEffect, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import ImageExtension from "@tiptap/extension-image";
import { sanitizeRichText } from "@/lib/sanitizeRichText";

function editorHtml(value: string) {
  if (/<\/?[a-z][^>]*>/i.test(value)) return sanitizeRichText(value);
  return value.split(/\r?\n\s*\r?\n/).map(line =>
    `<p>${line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br>")}</p>`
  ).join("");
}

export default function NewsRichEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false } }), ImageExtension],
    content: editorHtml(value),
    editorProps: { attributes: { id: "news-content", role: "textbox", "aria-label": "Полный текст новости", "aria-multiline": "true", class: "news-body min-h-48 p-3 outline-none" } },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });
  const active = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive("bold"), italic: editor?.isActive("italic"), underline: editor?.isActive("underline"),
    strike: editor?.isActive("strike"), bullets: editor?.isActive("bulletList"),
    numbers: editor?.isActive("orderedList"), quote: editor?.isActive("blockquote"),
    level: [2, 3, 4].find(level => editor?.isActive("heading", { level })) ?? 0,
  }) });

  useEffect(() => {
    if (!editor || (editor.isEmpty ? "" : editor.getHTML()) === value) return;
    editor.commands.setContent(editorHtml(value), { emitUpdate: false });
  }, [editor, value]);

  if (!editor) return <p role="status">Загружаем редактор…</p>;
  const chain = () => editor.chain().focus();
  const controls = [
    ["Жирный", active?.bold, () => chain().toggleBold().run()],
    ["Курсив", active?.italic, () => chain().toggleItalic().run()],
    ["Подчеркнуть", active?.underline, () => chain().toggleUnderline().run()],
    ["Зачеркнуть", active?.strike, () => chain().toggleStrike().run()],
    ["Список", active?.bullets, () => chain().toggleBulletList().run()],
    ["Нумерация", active?.numbers, () => chain().toggleOrderedList().run()],
    ["Цитата", active?.quote, () => chain().toggleBlockquote().run()],
  ] as const;
  const btn = "rounded-md border border-border px-2 py-1 text-xs font-medium aria-pressed:bg-primary aria-pressed:text-white";

  return (
    <div className="rounded-lg border border-border">
      <div role="group" aria-label="Форматирование новости" className="flex flex-wrap gap-1 border-b border-border bg-bg-light p-2">
        <select aria-label="Размер текста" value={active?.level ?? 0} className={btn} onChange={event => {
          const level = Number(event.target.value);
          if (level === 2 || level === 3 || level === 4) chain().setHeading({ level }).run();
          else chain().setParagraph().run();
        }}>
          <option value="0">Обычный текст</option><option value="2">Крупный заголовок</option>
          <option value="3">Подзаголовок</option><option value="4">Малый заголовок</option>
        </select>
        {controls.map(([label, pressed, run]) => <button key={label} type="button" className={btn} aria-pressed={!!pressed} onClick={run}>{label}</button>)}
        <button type="button" className={btn} aria-expanded={linkOpen} onClick={() => {
          setUrl(editor.getAttributes("link").href || ""); setError(""); setLinkOpen(!linkOpen);
        }}>Ссылка</button>
        <button type="button" className={btn} onClick={() => chain().extendMarkRange("link").unsetLink().run()}>Убрать ссылку</button>
        <button type="button" className={btn} onClick={() => chain().undo().run()}>Отменить действие</button>
        <button type="button" className={btn} onClick={() => chain().redo().run()}>Повторить действие</button>
      </div>
      {linkOpen && <div className="flex flex-wrap gap-2 p-2">
        <input aria-label="Адрес ссылки" placeholder="https://… или /catalog" value={url} onChange={event => setUrl(event.target.value)}
          onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} className="min-w-0 flex-1 rounded border border-border p-2 text-sm" />
        <button type="button" className={btn} onClick={() => {
          const href = url.trim();
          if (!/^(https?:\/\/[^/\s]+|\/(?!\/))[^\s\\<>]*$/i.test(href)) { setError("Укажите ссылку https:// или путь от корня сайта."); return; }
          if (editor.state.selection.empty && !editor.isActive("link")) {
            chain().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
          } else chain().extendMarkRange("link").setLink({ href }).run();
          setError(""); setLinkOpen(false);
        }}>Применить ссылку</button>
        {error && <p role="alert" className="w-full text-xs text-danger">{error}</p>}
      </div>}
      <EditorContent editor={editor} />
    </div>
  );
}
