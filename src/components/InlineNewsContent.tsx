"use client";

import { useInlineEdit } from "./InlineEditContext";
import InlineEditable from "./InlineEditable";
import { NewsBody } from "./NewsVisuals";

export function InlineNewsTitle({ id, title }: { id: string; title: string }) {
  const { editing } = useInlineEdit();

  if (!editing) {
    return <h1 className="text-3xl font-bold text-text-dark mb-2">{title}</h1>;
  }

  return (
    <div className="mb-2">
      <InlineEditable
        model="news"
        id={id}
        field="title"
        value={title}
        as="h1"
        className="text-3xl font-bold text-text-dark"
      />
    </div>
  );
}

export function InlineNewsContent({
  id,
  content,
}: {
  id: string;
  content: string;
}) {
  const { editing } = useInlineEdit();

  if (!editing) {
    return <NewsBody content={content} />;
  }

  return (
    <InlineEditable
      model="news"
      id={id}
      field="content"
      value={content}
      as="div"
      className="text-text-dark leading-relaxed"
      multiline
    />
  );
}
