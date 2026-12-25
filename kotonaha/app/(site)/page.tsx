import Link from "next/link";
import { Suspense } from "react";
import { Markdown } from "@/components/markdown";
import { ArticleMeta } from "@/components/article/meta";
import { ChapterLabel, novelTitle } from "@/components/article/novel";
import { Portrait, Seal } from "@/components/site/identity";
import { T } from "@/components/site/t";
import {
  getHomeInfo,
  getArticles,
  getNovel,
  type ArticleListItem,
} from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";
import { formatDate } from "@/lib/format";
import { articleHref, novelHref, tagHref } from "@/lib/routes";

export default async function HomePage() {
  const home = await getHomeInfo();
  const intro = home.introductionMarkdown.trim();
  return (
    <main className="site-wrap rise-in pb-16">
      <header className="masthead">
        <div className="min-w-0">
          <h1>{home.blogName}</h1>
          {home.ownerName && (
            <p className="author-name mt-5 font-medium">{home.ownerName}</p>
          )}
          {intro ? (
            <Markdown source={intro} className="prose mt-5 max-w-[36em]" />
          ) : (
            <p className="mt-5 font-prose text-[19px] leading-relaxed text-ink-secondary sm:text-[22px]">
              <T k="home.motto" />
            </p>
          )}
          <Link
            className="ink-link mt-6 inline-flex items-center gap-3 text-[14px]"
            href="/about"
          >
            <T k="home.more" /> <span aria-hidden>→</span>
          </Link>
        </div>
        <div className="mast-art">
          <Portrait className="author-photo" />
          <div className="signature" aria-hidden lang="ja">
            <span>
              言<small>の</small>葉
            </span>
            <Seal className="seal" />
          </div>
        </div>
      </header>
      <Suspense fallback={<div className="breath h-px bg-rule" />}>
        <Contents />
      </Suspense>
    </main>
  );
}

function Heading({ works = false }: { works?: boolean }) {
  return (
    <div className="section-title">
      <h2>
        <span>{works ? "02" : "01"}</span>
        <T k={works ? "home.literature" : "home.recent"} />
      </h2>
      <Link
        href={works ? "/works" : "/posts"}
        className="ink-link text-[14px] text-ink-secondary"
      >
        <T k={works ? "home.allWorks" : "home.allPosts"} /> →
      </Link>
    </div>
  );
}

async function Contents() {
  const lang = await resolveContentLang();
  const [posts, chapters, essays] = await Promise.all([
    getArticles({ lang, category: "technical", page: 1, limit: 5 }),
    getArticles({ lang, type: "novel", page: 1, limit: 1 }),
    getArticles({ lang, type: "essay", page: 1, limit: 4 }),
  ]);
  const [lead, ...rest] = posts?.items ?? [];
  const chapter = chapters?.items[0];
  const novel = chapter?.position
    ? await getNovel(chapter.position.novelId)
    : null;
  return (
    <>
      <section className="editorial-section">
        <Heading />
        <div>
          {lead ? (
            <>
              <article>
                <h3 className="font-short text-[24px] leading-snug sm:text-[30px]">
                  <Link
                    href={articleHref(lead, lead.language)}
                    className="ink-link"
                  >
                    {lead.title ?? <T k="type.short" />}
                  </Link>
                </h3>
                {lead.summary && (
                  <p className="mt-3 max-w-[40em] text-[16px] leading-[1.85] text-ink-secondary">
                    {lead.summary}
                  </p>
                )}
                <ArticleMeta
                  className="mt-5"
                  date={lead.firstPublishedAt}
                  wordCount={lead.wordCount}
                  readingMinutes={lead.readingMinutes}
                >
                  {lead.tags.slice(0, 3).map((tag) => (
                    <Link key={tag} href={tagHref(tag)} className="ink-link">
                      #{tag}
                    </Link>
                  ))}
                </ArticleMeta>
              </article>
              {rest.length > 0 && (
                <div className="mt-8 border-t border-rule">
                  <BriefList items={rest} />
                </div>
              )}
            </>
          ) : (
            <p className="muted">
              <T k={posts ? "home.empty" : "home.unavailable"} />
            </p>
          )}
        </div>
      </section>
      <section className="editorial-section">
        <Heading works />
        <div className="grid gap-9 sm:grid-cols-2 sm:gap-12">
          <div>
            <h3 className="column-label">
              <Link className="ink-link" href="/works#novels">
                <T k="works.novels" />
              </Link>
            </h3>
            {novel ? (
              <div>
                <Link
                  className="ink-link font-prose text-[25px]"
                  href={novelHref(novel.id)}
                >
                  {novelTitle(novel, lang)}
                </Link>
                {chapter?.position && (
                  <p className="mt-3 text-[14px] text-ink-secondary">
                    <Link
                      className="ink-link"
                      href={articleHref(chapter, chapter.language)}
                    >
                      <ChapterLabel {...chapter.position} /> {chapter.title} →
                    </Link>
                  </p>
                )}
                {novel.description && (
                  <p className="mt-3 line-clamp-3 font-prose text-[17px] leading-relaxed text-ink-secondary">
                    {novel.description}
                  </p>
                )}
                <p className="mt-4 font-mono text-[12px] text-ink-tertiary">
                  {novel.chapterCount} <T k="works.chapters" /> ·{" "}
                  {formatDate(novel.latestChapterAt)}
                </p>
              </div>
            ) : (
              <p className="muted">
                <T
                  k={chapters && !chapter ? "home.empty" : "home.unavailable"}
                />
              </p>
            )}
          </div>
          <div>
            <h3 className="column-label">
              <Link className="ink-link" href="/works#essays">
                <T k="works.essays" />
              </Link>
            </h3>
            {essays?.items.length ? (
              <BriefList items={essays.items} literary />
            ) : (
              <p className="muted">
                <T k={essays ? "home.empty" : "home.unavailable"} />
              </p>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

function BriefList({
  items,
  literary = false,
}: {
  items: ArticleListItem[];
  literary?: boolean;
}) {
  return (
    <ul className={literary ? "-mt-3" : ""}>
      {items.map((a) => (
        <li key={a.id}>
          <Link
            href={articleHref(a, a.language)}
            className="group flex items-baseline gap-4 py-3 transition-colors hover:text-accent sm:gap-6"
          >
            {!literary && (
              <time
                dateTime={a.firstPublishedAt}
                className="font-mono text-[12px] text-ink-tertiary"
              >
                {formatDate(a.firstPublishedAt)}
              </time>
            )}
            <span
              className={literary ? "font-prose text-[19px]" : "text-[16px]"}
            >
              {a.title ?? <T k="type.short" />}
            </span>
            <span
              aria-hidden
              className="ml-auto text-ink-tertiary transition-transform duration-200 group-hover:translate-x-1 group-hover:text-accent"
            >
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
