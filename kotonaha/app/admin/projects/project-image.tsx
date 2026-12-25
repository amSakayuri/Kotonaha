import Image from "next/image";
import { useState } from "react";
import { validUrl } from "./api";

export function ProjectImage({
  src,
  className,
  alt = "",
}: {
  src: string;
  className: string;
  alt?: string;
}) {
  const [failed, setFailed] = useState("");
  if (!validUrl(src) || src === failed) {
    return (
      <span
        role="img"
        aria-label="图片加载失败"
        title="图片加载失败"
        className={
          className + " grid place-items-center text-xs text-ink-tertiary"
        }
      >
        {alt ? "封面加载失败" : "×"}
      </span>
    );
  }
  return (
    <Image
      unoptimized
      src={src}
      alt={alt}
      width={320}
      height={200}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setFailed(src)}
    />
  );
}
