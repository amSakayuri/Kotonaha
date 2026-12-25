import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/article/list";
import { T } from "@/components/site/t";
import { getAllArticles } from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";
import { tagHref } from "@/lib/routes";

export const metadata: Metadata = { title: "标签" };

type Sort = "count" | "name";

export default function TagsPage({ searchParams }: PageProps<"/tags">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-16 pb-32 sm:px-8 lg:pt-24">
      <Suspense fallback={<ListSkeleton />}>
        <TagIndex searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Sort names in pinyin order for Chinese, alphabetical for Latin.
const collator = new Intl.Collator(["zh-Hans-CN-u-co-pinyin", "en"], {
  sensitivity: "base",
  numeric: true,
});

async function TagIndex({
  searchParams,
}: {
  searchParams: PageProps<"/tags">["searchParams"];
}) {
  const sp = await searchParams;
  const sort: Sort = sp.sort === "count" ? "count" : "name";
  // No tag-list endpoint yet: tally tags across all published articles.
  const articles = await getAllArticles(await resolveContentLang());

  const counts = new Map<string, number>();
  for (const a of articles ?? [])
    for (const tag of a.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const tags = [...counts.entries()].map(([name, count]) => ({ name, count }));
  tags.sort((a, b) =>
    sort === "name"
      ? collator.compare(a.name, b.name)
      : b.count - a.count || collator.compare(a.name, b.name),
  );
  const max = tags[0]?.count ?? 1;
  const groups = Map.groupBy(tags, ({ name }) =>
    sort === "count" ? "" : initial(name),
  );

  return (
    <div className="rise-in grid gap-y-12 lg:grid-cols-12 lg:gap-x-8">
      <header className="lg:col-span-3">
        <h1 className="flex items-baseline gap-3 text-[36px] leading-[1.3] font-semibold tracking-[-0.01em] text-ink">
          <span className="font-mono text-[14px] font-normal tracking-[0.08em] text-accent">
            04
          </span>
          <T k="tags.title" />
        </h1>
        {tags.length > 0 && (
          <p className="mt-3 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary">
            {tags.length} <T k="tags.count" />
          </p>
        )}
      </header>

      <div className="min-w-0 lg:col-span-8">
        {!articles ? (
          <p className="text-[15px] text-ink-tertiary">
            <T k="home.unavailable" />
          </p>
        ) : tags.length === 0 ? (
          <p className="text-[15px] text-ink-tertiary">
            <T k="tags.empty" />
          </p>
        ) : (
          <>
            <nav
              aria-label="Sort"
              className="mb-8 flex gap-5 border-b border-rule pb-4 text-[14px]"
            >
              <SortLink current={sort} value="name" />
              <SortLink current={sort} value="count" />
            </nav>

            {Array.from(groups.keys())
              .sort()
              .map((letter) => (
                <div
                  className="flex gap-x-6 border-b border-rule py-5"
                  key={letter}
                >
                  {letter && (
                    <h2 className="w-10 shrink-0 font-mono text-[18px] text-accent">
                      {letter === "~" ? "#" : letter}
                    </h2>
                  )}
                  <ul className="flex min-w-0 flex-wrap items-baseline gap-x-7 gap-y-4">
                    {groups.get(letter)?.map((tag) => (
                      <li className="max-w-full" key={tag.name}>
                        <Link
                          href={tagHref(tag.name)}
                          className={
                            "ink-link " +
                            (letter ? "text-[16px]" : sizeFor(tag.count, max))
                          }
                        >
                          {tag.name}
                          <sup className="ml-1.5 font-mono text-[11px] text-ink-tertiary">
                            {tag.count}
                          </sup>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </>
        )}
      </div>
    </div>
  );
}

/** Three restrained size steps — hierarchy through type, not decoration. */
function sizeFor(count: number, max: number) {
  const r = count / max;
  if (max > 1 && r >= 0.66) return "text-[22px] font-medium";
  if (max > 1 && r >= 0.33) return "text-[18px]";
  return "text-[15px]";
}

function SortLink({ current, value }: { current: Sort; value: Sort }) {
  const active = current === value;
  return (
    <Link
      href={value === "name" ? "/tags" : "/tags?sort=count"}
      aria-current={active ? "true" : undefined}
      className={`transition-colors duration-[120ms] ${active ? "text-accent underline underline-offset-4" : "text-ink-secondary hover:text-ink"}`}
    >
      <T k={value === "count" ? "tags.byCount" : "tags.byName"} />
    </Link>
  );
}

// Start of each pinyin range in the Chinese collator, skipping I, U and V.
const initials = "ABCDEFGHJKLMNOPQRSTWXYZ";
const boundaries = Array.from("阿八嚓咑妸发旮哈讥喀垃妈拿噢啪七然撒塌挖昔压匝");
function initial(name: string) {
  const first = Array.from(name)[0] ?? "";
  if (/^[a-z]$/i.test(first)) return first.toUpperCase();
  if (!/\p{Script=Han}/u.test(first)) return "~";
  const i = boundaries.findLastIndex(
    (start) => collator.compare(first, start) >= 0,
  );
  return initials[Math.max(0, i)];
}
