import { BookCover } from "@/components/article/book-cover";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import {
  ArticleRow,
  ListSkeleton,
  Pagination,
} from "@/components/article/list";
import { novelTitle } from "@/components/article/novel";
import { T } from "@/components/site/t";
import { getArticles, getNovels, type Novel } from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";
import { formatDate } from "@/lib/format";
import type { ContentLang } from "@/lib/i18n";
import { articleHref, novelHref } from "@/lib/routes";

export const metadata: Metadata = { title: "作品" };

const ESSAY_PAGE_SIZE = 10;

export default function WorksPage({ searchParams }: PageProps<"/works">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-16 pb-32 sm:px-8 lg:pt-24">
      <h1 className="rise-in mb-10 flex items-baseline gap-3 text-[36px] leading-[1.3] font-semibold tracking-[-0.01em] text-ink lg:mb-14">
        <span className="font-mono text-[14px] font-normal tracking-[0.08em] text-accent">
          02
        </span>
        <T k="works.title" />
      </h1>

      <Section id="novels" index="01" title={<T k="works.novels" />}>
        <Suspense fallback={<ListSkeleton />}>
          <Novels />
        </Suspense>
      </Section>

      <Section id="essays" index="02" title={<T k="works.essays" />}>
        <Suspense fallback={<ListSkeleton />}>
          <Essays searchParams={searchParams} />
        </Suspense>
      </Section>
    </main>
  );
}

function Section({
  id,
  index,
  title,
  children,
}: {
  id: string;
  index: string;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="rise-in grid scroll-mt-24 gap-y-5 lg:grid-cols-12 lg:gap-x-8 [&+&]:mt-12 lg:[&+&]:mt-16"
    >
      <h2 className="flex items-baseline gap-3 font-prose text-[24px] font-bold text-ink lg:col-span-3">
        <span className="font-mono text-[12px] tracking-[0.08em] text-accent">
          {index}
        </span>
        {title}
      </h2>
      <div className="min-w-0 lg:col-span-8">{children}</div>
    </section>
  );
}

function Notice({
  k,
}: {
  k: "home.unavailable" | "works.novelsEmpty" | "works.essaysEmpty";
}) {
  return (
    <p className="text-[15px] text-ink-tertiary">
      <T k={k} />
    </p>
  );
}

/* ── Novels ─────────────────────────────────────────────────────────── */

async function Novels() {
  const lang = await resolveContentLang();
  const data = await getNovels(1, 100);
  if (!data) return <Notice k="home.unavailable" />;
  if (data.items.length === 0) return <Notice k="works.novelsEmpty" />;

  return (
    <ol className="border-t border-rule">
      {data.items.map((novel) => (
        <NovelRow key={novel.id} novel={novel} lang={lang} />
      ))}
    </ol>
  );
}

function NovelRow({ novel, lang }: { novel: Novel; lang: ContentLang }) {
  const title = novelTitle(novel, lang);
  const subtitle =
    lang === "en" ? (novel.titleEn ? novel.titleZh : null) : novel.titleEn;
  return (
    <li className="group relative grid grid-cols-[80px_1fr] items-start gap-x-5 border-b border-rule py-8 sm:grid-cols-[144px_1fr] sm:gap-x-9 sm:py-10">
      <BookCover title={novel.titleZh} />
      <div className="min-w-0">
        <h3
          lang={lang === "en" && novel.titleEn ? "en" : "zh-CN"}
          className="font-prose text-[22px] sm:text-[26px] leading-[1.45] text-ink"
        >
          <Link
            href={novelHref(novel.id)}
            className="transition-colors duration-[120ms] group-hover:text-accent after:absolute after:inset-0 after:content-['']"
          >
            {title}
          </Link>
        </h3>
        {subtitle && (
          <p className="mt-1 font-prose text-[16px] text-ink-tertiary">
            {subtitle}
          </p>
        )}
        {novel.description && (
          <p className="mt-3 line-clamp-3 font-prose text-[16px] leading-[1.8] whitespace-pre-line text-ink-secondary">
            {novel.description}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
          <p className="flex flex-wrap items-baseline gap-x-3 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary">
            <span>
              {novel.chapterCount} <T k="works.chapters" />
            </span>
            <span aria-hidden>·</span>
            <span>
              <T k="works.latest" /> {formatDate(novel.latestChapterAt)}
            </span>
          </p>
          <p className="relative z-10 flex flex-wrap gap-x-5 gap-y-3 text-[14px]">
            <Link
              href={novelHref(novel.id)}
              className="text-ink-secondary transition-colors duration-[120ms] hover:text-accent"
            >
              <T k="works.toc" /> →
            </Link>
            {/* No ?lang=: the locale cookie decides and the API falls back if needed. */}
            <Link
              href={articleHref({ id: novel.firstChapterId, type: "novel" })}
              className="text-ink-secondary transition-colors duration-[120ms] hover:text-accent"
            >
              <T k="works.startReading" /> →
            </Link>
          </p>
        </div>
      </div>{" "}
    </li>
  );
}

/* ── Essays ─────────────────────────────────────────────────────────── */

async function Essays({
  searchParams,
}: {
  searchParams: PageProps<"/works">["searchParams"];
}) {
  const params = await searchParams;
  const lang = await resolveContentLang(params.lang);
  const rawPage = Number(
    Array.isArray(params.page) ? params.page[0] : params.page,
  );
  const page =
    Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 10000 ? rawPage : 1;

  const data = await getArticles({
    lang,
    type: "essay",
    page,
    limit: ESSAY_PAGE_SIZE,
  });
  if (!data) return <Notice k="home.unavailable" />;
  if (data.items.length === 0) return <Notice k="works.essaysEmpty" />;

  const pageCount = Math.max(1, Math.ceil(data.total / data.limit));
  return (
    <>
      <ol className="border-t border-rule">
        {data.items.map((item) => (
          <ArticleRow key={item.id} article={item} hideType />
        ))}
      </ol>
      {pageCount > 1 && (
        <Pagination
          page={data.page}
          pageCount={pageCount}
          basePath="/works"
          hash="#essays"
        />
      )}
    </>
  );
}
