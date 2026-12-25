import Link from "next/link";
import { Suspense } from "react";
import {
  ArticleRow,
  ListSkeleton,
  Pagination,
} from "@/components/article/list";
import { T } from "@/components/site/t";
import { getArticles } from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";
import { tagHref } from "@/lib/routes";

const PAGE_SIZE = 20;

/** Route params arrive percent-encoded for non-ASCII segments; decode defensively. */
function decodeTag(raw: string) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function generateMetadata({ params }: PageProps<"/tags/[tag]">) {
  return { title: `#${decodeTag((await params).tag)}` };
}

export default function TagPage(props: PageProps<"/tags/[tag]">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-16 pb-32 sm:px-8 lg:pt-24">
      <Suspense fallback={<ListSkeleton />}>
        <TagArticles {...props} />
      </Suspense>
    </main>
  );
}

async function TagArticles({ params, searchParams }: PageProps<"/tags/[tag]">) {
  const [{ tag: rawTag }, sp] = await Promise.all([params, searchParams]);
  const tag = decodeTag(rawTag).trim();
  const lang = await resolveContentLang(sp.lang);
  const rawPage = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page =
    Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 10000 ? rawPage : 1;

  // The API only accepts 1–60 character tags.
  const valid = tag.length >= 1 && [...tag].length <= 60;
  const data = valid
    ? await getArticles({ lang, tag, page, limit: PAGE_SIZE })
    : null;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="rise-in grid gap-y-10 lg:grid-cols-12 lg:gap-x-8">
      <header className="lg:col-span-3">
        <p className="font-mono text-[12px] tracking-[0.04em] text-ink-tertiary">
          <Link
            href="/tags"
            className="transition-colors duration-[120ms] hover:text-accent"
          >
            <span className="text-accent">04</span> <T k="tags.all" />
          </Link>
        </p>
        <h1 className="mt-4 text-[32px] leading-[1.35] font-semibold tracking-[-0.01em] break-words text-ink">
          <span className="mr-1 text-ink-tertiary">#</span>
          {tag}
        </h1>
        {data && (
          <p className="mt-3 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary">
            {data.total} <T k="tags.articles" />
          </p>
        )}
      </header>

      <div className="min-w-0 lg:col-span-8">
        {valid && !data ? (
          <p className="text-[15px] text-ink-tertiary">
            <T k="home.unavailable" />
          </p>
        ) : !data || data.items.length === 0 ? (
          <p className="border-t border-rule pt-8 text-[15px] text-ink-tertiary">
            <T k="tags.tagEmpty" />
          </p>
        ) : (
          <>
            <ol className="border-t border-rule">
              {data.items.map((item) => (
                <ArticleRow key={item.id} article={item} />
              ))}
            </ol>
            {pageCount > 1 && (
              <Pagination
                page={data.page}
                pageCount={pageCount}
                basePath={tagHref(tag)}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
