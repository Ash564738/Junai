"use client";

import { useState } from "react";
import { BookHeart } from "lucide-react";

export function ContentCover({
  src,
  alt = "",
  className,
  imageClassName = "",
  loading = "lazy",
}: {
  src: string | null;
  alt?: string;
  className: string;
  imageClassName?: string;
  loading?: "eager" | "lazy";
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = src !== null && failedSrc === src;

  return (
    <div className={`relative overflow-hidden bg-paper ${className}`}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading={loading}
          decoding="async"
          onError={() => setFailedSrc(src)}
          className={`h-full w-full object-cover ${imageClassName}`}
        />
      ) : (
        <div className="grid h-full w-full place-items-center text-moss" aria-label="Chưa có ảnh bìa">
          <BookHeart aria-hidden="true" className="size-6 opacity-70" />
        </div>
      )}
    </div>
  );
}
