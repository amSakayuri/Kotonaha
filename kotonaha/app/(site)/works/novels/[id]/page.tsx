import { BookCover } from "@/components/article/book-cover";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/article/list";
import { novelTitle } from "@/components/article/novel";
import { T } from "@/components/site/t";
import { getArticles, getNovel, type ArticleListItem } from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";
import { formatDate, groupDigits } from "@/lib/format";
import { articleHref } from "@/lib/routes";

export async function generateMetadata({
  params,
}: PageProps<"/works/novels/[id]">) {
  const novel = await getNovel((await params).id);
  return { title: novel?.titleZh };
}

export default function NovelPage(props: PageProps<"/works/novels/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-16 pb-32 sm:px-8 lg:pt-24">
      <Suspense fallback={<ListSkeleton />}>
        <NovelContents {...props} />
      </Suspense>
    </main>
  );
}

const MAX_PAGES = 50; // 50 × 100 chapters

async function NovelContents({
  params,
  searchParams,
}: PageProps<"/works/novels/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const lang = await resolveContentLang(sp.lang);
  const novel = await getNovel(id);
  if (!novel) notFound();

  // Chapters come back in volume / chapter order when filtered by novelId.
  const chapters: ArticleListItem[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const data = await getArticles({ lang, novelId: id, page, limit: 100 });
    if (!data) break;
    chapters.push(...data.items);
    if (page * data.limit >= data.total) break;
  }

  const volumes = new Map<number, ArticleListItem[]>();
  for (const c of chapters) {
    const v = c.position?.volume ?? 1;
    volumes.set(v, [...(volumes.get(v) ?? []), c]);
  }
  const words = chapters.reduce((sum, c) => sum + c.wordCount, 0);
  const title = novelTitle(novel, lang);
  const subtitle =
    lang === "en" ? (novel.titleEn ? novel.titleZh : null) : novel.titleEn;

  return (
    <div className="rise-in grid gap-y-10 lg:grid-cols-12 lg:gap-x-8">
      <aside className="lg:col-span-3">
        <p className="font-mono text-[12px] leading-[1.9] tracking-[0.04em] text-ink-tertiary">
          <Link
            href="/works"
            className="transition-colors duration-[120ms] hover:text-accent"
          >
            <span className="text-accent">02</span> <T k="nav.works" />
          </Link>
          <span className="mx-2 text-rule">/</span>
          <Link
            href="/works#novels"
            className="transition-colors duration-[120ms] hover:text-accent"
          >
            <T k="works.novels" />
          </Link>
        </p>
        <div className="mt-8 hidden w-40 lg:block">
          <BookCover title={novel.titleZh} />
        </div>
      </aside>

      <div className="min-w-0 lg:col-span-8">
        <header className="border-b border-rule pb-8">
          <h1
            lang={lang === "en" && novel.titleEn ? "en" : "zh-CN"}
            className="font-prose text-[32px] leading-[1.35] font-bold tracking-[-0.01em] text-ink sm:text-[40px]"
          >
            {title}
          </h1>
          {subtitle && (
            <p className="mt-2 font-prose text-[18px] text-ink-tertiary">
              {subtitle}
            </p>
          )}
          <p className="mt-5 flex flex-wrap items-baseline gap-x-3 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary">
            <span>
              {chapters.length} <T k="works.chapters" />
            </span>
            <span aria-hidden>·</span>
            <span>
              {groupDigits(words)} <T k="post.words" />
            </span>
            <span aria-hidden>·</span>
            <span>
              <T k="works.latest" /> {formatDate(novel.latestChapterAt)}
            </span>
          </p>
          {novel.description && (
            <p className="mt-6 max-w-[38em] font-prose text-[17px] leading-[1.9] whitespace-pre-line text-ink-secondary">
              {novel.description}
            </p>
          )}
        </header>

        {chapters.length === 0 ? (
          <p className="mt-10 text-[15px] text-ink-tertiary">
            <T k="home.unavailable" />
          </p>
        ) : (
          <div className="mt-6">
            {[...volumes.entries()].map(([volume, list]) => (
              <section key={volume} className="mt-10 first:mt-4">
                {volumes.size > 1 && (
                  <h2 className="mb-2 font-mono text-[12px] tracking-[0.1em] text-accent">
                    <T k="works.volume" /> {String(volume).padStart(2, "0")}
                  </h2>
                )}
                <ol>
                  {list.map((c) => (
                    <ChapterRow key={c.id} chapter={c} />
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Book-style contents line: Ch.03  Title ········ 2026.12.10 */
function ChapterRow({ chapter }: { chapter: ArticleListItem }) {
  return (
    <li>
      <Link
        href={articleHref(chapter, chapter.language)}
        className="group flex items-baseline gap-4 border-b border-rule py-4 transition-colors duration-[120ms]"
      >
        <span className="w-12 shrink-0 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary group-hover:text-accent">
          Ch.{String(chapter.position?.chapter ?? 0).padStart(2, "0")}
        </span>
        <span
          lang={chapter.language === "en" ? "en" : "zh-CN"}
          className="min-w-0 truncate font-prose text-[18px] text-ink group-hover:text-accent"
        >
          {chapter.title}
        </span>
        <span
          aria-hidden
          className="mx-1 min-w-6 flex-1 translate-y-[-0.25em] border-b border-dotted border-ink-tertiary/50"
        />
        <time
          dateTime={chapter.firstPublishedAt}
          className="shrink-0 font-mono text-[12px] text-ink-tertiary"
        >
          {formatDate(chapter.firstPublishedAt)}
        </time>
      </Link>
    </li>
  );
}
