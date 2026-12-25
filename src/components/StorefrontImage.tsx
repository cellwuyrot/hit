"use client";

import { useState } from "react";
import Image, { type ImageProps } from "next/image";

type Props = Omit<ImageProps, "src" | "fill" | "onError"> & { src: string };

export default function StorefrontImage({ src, ...props }: Props) {
  const url = src.trim().replace(/^\/uploads\//, "/api/uploads/");
  return <ImageWithFallback key={url} src={url} {...props} />;
}

function ImageWithFallback({ src, alt, unoptimized, ...props }: Props) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="absolute inset-0 flex items-center justify-center bg-bg-light px-1 text-center text-xs text-text-gray">
        Фото недоступно
      </span>
    );
  }

  return (
    <Image
      {...props}
      src={src}
      alt={alt}
      fill
      unoptimized={unoptimized || /^(https?:|\/\/|\/api\/uploads\/)/i.test(src)}
      onError={() => setFailed(true)}
    />
  );
}
