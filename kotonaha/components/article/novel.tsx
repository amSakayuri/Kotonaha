import type { Novel } from "@/lib/api/public";
import type { ContentLang } from "@/lib/i18n";

export function novelTitle(novel: Novel, lang: ContentLang) {
  return lang === "en" && novel.titleEn ? novel.titleEn : novel.titleZh;
}

/** "Vol.1 · Ch.3" — locale-neutral so it reads in both languages. */
export function ChapterLabel({
  volume,
  chapter,
}: {
  volume: number;
  chapter: number;
}) {
  return (
    <span className="font-mono">
      Vol.{volume} · Ch.{chapter}
    </span>
  );
}
