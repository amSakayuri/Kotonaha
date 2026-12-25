import type { ReactNode } from "react";
import { T } from "@/components/site/t";
import { formatDate, groupDigits } from "@/lib/format";

/** Mono meta row: date · views · words · minutes (docs/ui/components.md). */
export function ArticleMeta({
  date,
  views,
  wordCount,
  readingMinutes,
  children,
  className = "",
}: {
  date?: string;
  views?: string | null;
  wordCount?: number;
  readingMinutes?: number;
  children?: ReactNode;
  className?: string;
}) {
  const items: ReactNode[] = date
    ? [
        <time key="date" dateTime={date}>
          {formatDate(date)}
        </time>,
      ]
    : [];
  if (views != null) {
    items.push(
      <span key="views">
        {groupDigits(views)} <T k="post.views" />
      </span>,
    );
  }
  if (wordCount != null) {
    items.push(
      <span key="words">
        {groupDigits(wordCount)} <T k="post.words" />
      </span>,
    );
  }
  if (readingMinutes != null) {
    items.push(
      <span key="minutes">
        {readingMinutes} <T k="post.minutes" />
      </span>,
    );
  }
  return (
    <p
      className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary ${className}`}
    >
      {items.flatMap((item, i) =>
        i === 0
          ? [item]
          : [
              <span key={`sep-${i}`} aria-hidden>
                ·
              </span>,
              item,
            ],
      )}
      {children}
    </p>
  );
}
