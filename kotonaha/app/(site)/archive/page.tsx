import { YearLinks } from "@/components/article/reading-guide";
import { Filters, parseType } from "@/components/article/filters";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/article/list";
import { T } from "@/components/site/t";
import { getArchive, type ArchiveEntry } from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";
import { dateParts, groupDigits } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { articleHref } from "@/lib/routes";

export const metadata: Metadata = { title: "归档" };

const TYPE_LABEL: Record<ArchiveEntry["type"], MessageKey> = {
  short: "type.short",
  discussion: "type.discussion",
  novel: "type.novel",
  essay: "type.essay",
};

export default function ArchivePage(props: PageProps<"/archive">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-16 pb-32 sm:px-8 lg:pt-24">
      <Suspense fallback={<ListSkeleton />}>
        <Archive {...props} />
      </Suspense>
    </main>
  );
}

type Month = { key: string; month: string; items: ArchiveEntry[] };
type Year = { year: string; count: number; months: Month[] };

function groupByYearMonth(items: ArchiveEntry[]): Year[] {
  const sorted = [...items].sort((a, b) =>
    b.firstPublishedAt.localeCompare(a.firstPublishedAt),
  );
  const years: Year[] = [];
  for (const item of sorted) {
    const d = dateParts(item.firstPublishedAt);
    let year = years.at(-1);
    if (year?.year !== d.year) {
      year = { year: d.year, count: 0, months: [] };
      years.push(year);
    }
    let month = year.months.at(-1);
    if (month?.month !== d.month) {
      month = { key: `${d.year}-${d.month}`, month: d.month, items: [] };
      year.months.push(month);
    }
    month.items.push(item);
    year.count++;
  }
  return years;
}

async function Archive({ searchParams }: PageProps<"/archive">) {
  const params = await searchParams;
  const lang = await resolveContentLang(params.lang);
  const type = parseType(params.type);
  const data = await getArchive(lang);
  const items = data?.filter((item) => !type || item.type === type);
  const years = items ? groupByYearMonth(items) : [];

  return (
    <div className="rise-in grid gap-y-12 lg:grid-cols-12 lg:gap-x-8">
      {/* Title + sticky year index */}
      <aside className="lg:col-span-3">
        <div className="lg:sticky lg:top-28">
          <h1 className="flex items-baseline gap-3 text-[36px] leading-[1.3] font-semibold tracking-[-0.01em] text-ink">
            <span className="font-mono text-[14px] font-normal tracking-[0.08em] text-accent">
              03
            </span>
            <T k="archive.title" />
          </h1>
          {items && items.length > 0 && (
            <>
              <p className="mt-3 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary">
                {groupDigits(items.length)} <T k="archive.total" />
              </p>
              <YearLinks
                years={years.map(({ year, count }) => ({ year, count }))}
              />
            </>
          )}
        </div>
      </aside>

      <div className="min-w-0 lg:col-span-8">
        <div className="mb-8">
          <Filters path="/archive" lang={lang} type={type} />
        </div>
        {!items ? (
          <p className="text-[15px] text-ink-tertiary">
            <T k="home.unavailable" />
          </p>
        ) : items.length === 0 ? (
          <p className="text-[15px] text-ink-tertiary">
            <T k="archive.empty" />
          </p>
        ) : (
          <Timeline years={years} lang={lang} />
        )}
      </div>
    </div>
  );
}

/*
 * One continuous rail. Layout per row: [date column] [rail] [entry].
 * The rail is the left border of the entry column; markers sit on it.
 */
function Timeline({ years, lang }: { years: Year[]; lang: "zh" | "en" }) {
  return (
    <ol>
      {years.map((y) => (
        <li key={y.year} id={`y${y.year}`} className="scroll-mt-24">
          {/* Year marker */}
          <div className="grid grid-cols-[4rem_1fr] gap-x-5 sm:grid-cols-[5.5rem_1fr] sm:gap-x-8">
            <div />
            <div className="relative border-l border-rule pt-2 pb-6 pl-6 sm:pl-8">
              <span
                aria-hidden
                className="absolute top-[1.35rem] -left-[5px] size-[9px] rounded-full bg-accent"
              />
              <h2 className="flex items-baseline gap-3 font-mono text-[32px] leading-none tracking-[0.02em] text-ink">
                {y.year}
                <span className="text-[12px] tracking-[0.04em] text-ink-tertiary">
                  {y.count} <T k="archive.total" />
                </span>
              </h2>
            </div>
          </div>

          <ol>
            {y.months.map((m) => (
              <li key={m.key}>
                {/* Month label */}
                <div className="grid grid-cols-[4rem_1fr] gap-x-5 sm:grid-cols-[5.5rem_1fr] sm:gap-x-8">
                  <div className="pt-4 text-right font-mono text-[15px] tracking-[0.08em] text-accent">
                    {m.month}
                  </div>
                  <div className="relative border-l border-rule pt-4 pb-1 pl-6 sm:pl-8">
                    <span
                      aria-hidden
                      className="absolute top-[1.55rem] -left-[4px] h-px w-[7px] bg-ink-tertiary"
                    />
                  </div>
                </div>

                <ol>
                  {m.items.map((item) => (
                    <Entry key={item.id} item={item} lang={lang} />
                  ))}
                </ol>
              </li>
            ))}
          </ol>

          {/* Breathing room between years, rail continues */}
          <div className="grid grid-cols-[4rem_1fr] gap-x-5 sm:grid-cols-[5.5rem_1fr] sm:gap-x-8">
            <div />
            <div className="h-12 border-l border-rule" />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Entry({ item, lang }: { item: ArchiveEntry; lang: "zh" | "en" }) {
  const d = dateParts(item.firstPublishedAt);
  const fontClass =
    item.type === "short" || item.type === "discussion"
      ? "font-short"
      : "font-prose";
  return (
    <li className="group relative grid grid-cols-[4rem_1fr] gap-x-5 sm:grid-cols-[5.5rem_1fr] sm:gap-x-8">
      <time
        dateTime={item.firstPublishedAt}
        className="pt-[0.7rem] text-right font-mono text-[12px] tracking-[0.04em] text-ink-tertiary transition-colors duration-[120ms] group-hover:text-accent"
      >
        {d.day}
      </time>
      <div className="relative border-l border-rule py-2 pl-6 sm:pl-8">
        <span
          aria-hidden
          className="absolute top-[1.2rem] -left-[3.5px] size-[6px] rounded-full border border-ink-tertiary bg-paper transition-colors duration-[240ms] group-hover:border-accent group-hover:bg-accent"
        />
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <Link
            href={articleHref(item, lang)}

            className={`${fontClass} text-[18px] leading-[1.6] text-ink transition-colors duration-[120ms] group-hover:text-accent after:absolute after:inset-0 after:content-['']`}
          >
            {item.title ?? <T k="type.short" />}
          </Link>
          <span className="font-mono text-[11px] tracking-[0.04em] text-ink-tertiary">
            <T k={TYPE_LABEL[item.type]} />
            <span aria-hidden className="mx-2">
              ·
            </span>
            {groupDigits(item.wordCount)} <T k="post.words" />
          </span>
        </div>
      </div>
    </li>
  );
}
