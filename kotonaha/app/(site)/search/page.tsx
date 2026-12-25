import Form from "next/form";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton, Pagination } from "@/components/article/list";
import { ArticleMeta } from "@/components/article/meta";
import { T } from "@/components/site/t";
import { searchArticles } from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";
import { tagHref } from "@/lib/routes";

export const metadata: Metadata = { title: "搜索", robots: { index: false } };

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
      <Suspense fallback={<ListSkeleton />}>
        <Results {...props} />
      </Suspense>
    </main>
  );
}

async function Results({ searchParams }: PageProps<"/search">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const rawPage = Number(params.page);
  const page =
    Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 50 ? rawPage : 1;
  const lang = await resolveContentLang(params.lang);
  const tooLong = [...q].length > 200;
  const data = q && !tooLong ? await searchArticles(q, lang, page) : null;
  const count = Math.min(50, Math.ceil((data?.estimatedTotal ?? 0) / 20));
  return (
    <div className="rise-in grid gap-y-8 lg:grid-cols-12 lg:gap-x-8">
      <h1 className="text-[36px] font-semibold lg:col-span-3">
        <T k="search.label" />
      </h1>
      <div className="min-w-0 lg:col-span-8">
        <Form
          key={q}
          role="search"
          action="/search"
          className="flex items-center gap-4 border-b border-rule focus-within:border-ink"
        >
          <label className="sr-only" htmlFor="search-term">
            <T k="search.placeholder" />
          </label>
          <input
            type="search"
            id="search-term"
            name="q"
            required
            autoFocus={!q}
            maxLength={200}
            defaultValue={q}
            className="h-14 min-w-0 flex-1 bg-transparent text-[24px] outline-none"
          />
          <button className="ink-link h-11 font-medium">
            <T k="search.label" /> →
          </button>
        </Form>
        <p role="status" className="mt-6 text-[14px] text-ink-secondary">
          {!q ? (
            <T k="search.prompt" />
          ) : tooLong ? (
            <T k="search.limit" />
          ) : !data ? (
            <T k="home.unavailable" />
          ) : !data.items.length ? (
            <T k="search.empty" />
          ) : (
            <>
              {data.estimatedTotal} <T k="search.results" />
            </>
          )}
        </p>
        <ol>
          {data?.items.map((item) => (
            <li key={item.id} className="border-b border-rule py-8">
              {/* Search returns an ID without a section. ArticlePage resolves the canonical section. */}
              <h2 className="text-[22px]">
                <Link
                  className="ink-link"
                  href={"/posts/" + item.id + "?lang=" + lang}
                >
                  {item.title}
                </Link>
              </h2>
              {item.summary && (
                <p className="mt-2 leading-relaxed text-ink-secondary">
                  {item.summary}
                </p>
              )}
              <ArticleMeta
                date={item.publishedAt}
                wordCount={item.wordCount}
                readingMinutes={item.readingMinutes}
                className="mt-3"
              >
                {item.tags.map((tag) => (
                  <Link
                    key={tag.slug}
                    href={tagHref(tag.name)}
                    className="ink-link"
                  >
                    #{tag.name}
                  </Link>
                ))}
              </ArticleMeta>
            </li>
          ))}
        </ol>
        {(count > 1 || page > 1) && (
          <Pagination
            page={page}
            pageCount={Math.max(count, 1)}
            basePath={"/search?q=" + encodeURIComponent(q) + "&lang=" + lang}
          />
        )}
      </div>
    </div>
  );
}
