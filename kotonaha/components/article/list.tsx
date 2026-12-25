import { formatDate } from "@/lib/format";
import Link from "next/link";
import { T } from "@/components/site/t";
import type { ArticleListItem, ArticleSummary } from "@/lib/api/public";
import type { MessageKey } from "@/lib/i18n";
import { articleHref } from "@/lib/routes";
import { ArticleMeta } from "./meta";

const TYPE_LABEL: Record<ArticleSummary["type"], MessageKey> = {
  short: "type.short",
  discussion: "type.discussion",
  novel: "type.novel",
  essay: "type.essay",
};

export function ArticleRow({
  article,

  hideType = false,
}: {
  article: ArticleListItem;

  /** Hide the type label when the list is already scoped to one type. */
  hideType?: boolean;
}) {
  // Link to the language the API actually returned (falls back when the preferred one is missing).
  const href = articleHref(article, article.language);
  const isShort = article.type === "short";
  const fontClass =
    isShort || article.type === "discussion" ? "font-short" : "font-prose";

  return (
    <li
      className={`group relative grid gap-x-6 gap-y-2 border-b border-rule sm:grid-cols-[6rem_1fr] ${isShort ? "py-5" : "py-8"}`}
    >
      <time
        dateTime={article.firstPublishedAt}
        className="font-mono text-[12px] text-ink-tertiary group-hover:text-accent sm:pt-2"
      >
        {formatDate(article.firstPublishedAt)}
      </time>
      <div className="min-w-0">
        <h2
          className={`${fontClass} ${isShort ? "text-[18px]" : "text-[22px]"} leading-[1.5] text-ink`}
          lang={article.language === "en" ? "en" : "zh-CN"}
        >
          <Link
            href={href}
            className="transition-colors duration-[120ms] group-hover:text-accent after:absolute after:inset-0 after:content-['']"
          >
            {article.title ?? <T k="type.short" />}
          </Link>
        </h2>
        {article.summary && (
          <p
            className={`${fontClass} mt-2 ${isShort ? "line-clamp-1" : "line-clamp-2"} text-[16px] leading-[1.8] text-ink-secondary`}
            lang={article.language === "en" ? "en" : "zh-CN"}
          >
            {article.summary}
          </p>
        )}
        <ArticleMeta
          className="mt-3"

          views={article.viewCount}
          wordCount={article.wordCount}
          readingMinutes={article.readingMinutes}
        >
          {!hideType && (
            <>
              <span aria-hidden>·</span>
              <span>
                <T k={TYPE_LABEL[article.type]} />
              </span>
            </>
          )}
          {article.availableLanguages.length > 1 && (
            <span className="rounded-[2px] border border-rule px-1 text-[11px] leading-[16px]">
              ZH / EN
            </span>
          )}
        </ArticleMeta>
      </div>
    </li>
  );
}

export function Pagination({
  page,
  pageCount,
  basePath,
  hash = "",
}: {
  page: number;
  pageCount: number;
  basePath: string;
  hash?: string;
}) {
  const href = (p: number) => {
    const separator = basePath.includes("?") ? "&" : "?";
    return basePath + (p === 1 ? "" : separator + "page=" + p) + hash;
  };
  const pages = pageWindow(page, pageCount);
  const linkBase =
    "inline-flex h-10 min-w-10 items-center justify-center px-2 transition-colors duration-[120ms]";

  return (
    <nav
      aria-label="Pagination"
      className="mt-12 flex flex-wrap items-center justify-between gap-4 text-[14px]"
    >
      {page > 1 ? (
        <Link
          href={href(page - 1)}
          className={`${linkBase} text-ink-secondary hover:text-accent`}
        >
          ← <T k="posts.prev" />
        </Link>
      ) : (
        <span />
      )}
      <ol className="flex items-center font-mono text-[12px]">
        {pages.map((p, i) =>
          p === null ? (
            <li key={`gap-${i}`} className="px-1 text-ink-tertiary">
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                href={href(p)}
                aria-current={p === page ? "page" : undefined}
                className={`${linkBase} ${p === page ? "text-accent underline underline-offset-4" : "text-ink-tertiary hover:text-ink"}`}
              >
                {String(p).padStart(2, "0")}
              </Link>
            </li>
          ),
        )}
      </ol>
      {page < pageCount ? (
        <Link
          href={href(page + 1)}
          className={`${linkBase} text-ink-secondary hover:text-accent`}
        >
          <T k="posts.next" /> →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** 1 … (p-1) p (p+1) … N */
function pageWindow(page: number, count: number): (number | null)[] {
  const set = new Set(
    [1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count),
  );
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  for (const p of sorted) {
    if (out.length && p - (out[out.length - 1] as number) > 1) out.push(null);
    out.push(p);
  }
  return out;
}

export function ListSkeleton() {
  return (
    <div aria-hidden className="space-y-10 border-t border-rule pt-10">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="space-y-3">
          <div
            className="breath h-px bg-rule"
            style={{ width: `${70 - ((i * 13) % 30)}%` }}
          />
          <div
            className="breath h-px bg-rule"
            style={{ width: `${90 - ((i * 7) % 20)}%` }}
          />
        </div>
      ))}
    </div>
  );
}
