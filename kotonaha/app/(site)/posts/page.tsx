import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArticleRow,
  ListSkeleton,
  Pagination,
} from "@/components/article/list";
import { Filters, indexHref, parseType } from "@/components/article/filters";
import { T } from "@/components/site/t";
import { getAllArticles } from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";
import { dateParts } from "@/lib/format";

export const metadata: Metadata = { title: "文章" };
const PAGE_SIZE = 20;

export default function PostsPage(props: PageProps<"/posts">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
      <Suspense fallback={<ListSkeleton />}>
        <Index {...props} />
      </Suspense>
    </main>
  );
}

async function Index({ searchParams }: PageProps<"/posts">) {
  const params = await searchParams;
  const lang = await resolveContentLang(params.lang);
  const type = parseType(params.type, true);
  const data = await getAllArticles(lang, "technical");
  const years = new Map<string, number>();
  const entries = (data ?? [])
    .filter((item) => !type || item.type === type)
    .map((item) => {
      const year = dateParts(item.firstPublishedAt).year;
      years.set(year, (years.get(year) ?? 0) + 1);
      return { item, year };
    })
    .sort((a, b) =>
      b.item.firstPublishedAt.localeCompare(a.item.firstPublishedAt),
    );
  const year =
    typeof params.year === "string" && /^\d{4}$/.test(params.year)
      ? params.year
      : undefined;
  if (year && !years.has(year)) years.set(year, 0);
  const filtered = year
    ? entries.filter((entry) => entry.year === year)
    : entries;
  const count = Math.ceil(filtered.length / PAGE_SIZE);
  const page = Math.min(
    Math.max(count, 1),
    Number.isInteger(Number(params.page))
      ? Math.max(1, Number(params.page))
      : 1,
  );
  const list = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return (
    <div className="rise-in grid gap-y-5 lg:grid-cols-12 lg:gap-x-8">
      <aside className="lg:col-span-3">
        <div className="lg:sticky lg:top-28">
          <h1 className="flex items-baseline gap-3 text-[36px] leading-[1.3] font-semibold">
            <span className="font-mono text-[14px] font-normal text-accent">
              01
            </span>
            <T k="posts.title" />
          </h1>
          {data && (
            <p className="mt-3 font-mono text-[12px] text-ink-tertiary">
              {filtered.length} <T k="posts.count" />
            </p>
          )}
          {(years.size > 1 || year) && (
            <nav className="mt-4 flex flex-wrap gap-x-5 text-[14px] lg:mt-8 lg:max-w-40 lg:flex-col">
              {[undefined, ...Array.from(years.keys()).sort().reverse()].map(
                (value) => (
                  <Link
                    key={value ?? "all"}
                    href={indexHref("/posts", lang, type, value)}
                    aria-current={value === year ? "page" : undefined}
                    className="ink-link flex min-h-10 items-center justify-between gap-2 text-ink-secondary aria-[current=page]:text-accent"
                  >
                    {value ?? <T k="posts.allYears" />}
                    <span className="font-mono text-[12px]">
                      {value ? (years.get(value) ?? 0) : entries.length}
                    </span>
                  </Link>
                ),
              )}
            </nav>
          )}
        </div>
      </aside>
      <div className="min-w-0 lg:col-span-8">
        <Filters path="/posts" type={type} year={year} lang={lang} />
        {list.length ? (
          <ol>
            {list.map(({ item }) => (
              <ArticleRow key={item.id} article={item} hideType={!!type} />
            ))}
          </ol>
        ) : (
          <p className="muted pt-8">
            <T k={data ? "posts.empty" : "home.unavailable"} />
          </p>
        )}
        {count > 1 && (
          <Pagination
            page={page}
            pageCount={count}
            basePath={indexHref("/posts", lang, type, year)}
          />
        )}
      </div>
    </div>
  );
}
