import { ReadingGuide } from "./reading-guide";
import { Comments } from "./comments";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ArticleMeta } from "@/components/article/meta";
import { Markdown } from "@/components/markdown";
import { T } from "@/components/site/t";
import {
  getArchive,
  getArticle,
  getArticleViews,
  getNovel,
  type ArticleDetail,
} from "@/lib/api/public";
import { ChapterLabel, novelTitle } from "./novel";
import { resolveContentLang } from "@/lib/content-lang";
import { dateParts } from "@/lib/format";
import { CONTENT_LANG_NAMES, type ContentLang } from "@/lib/i18n";
import {
  articleHref,
  novelHref,
  sectionOf,
  type Section,
  tagHref,
} from "@/lib/routes";

type RouteProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function articleMetadata({ params, searchParams }: RouteProps) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const article = await getArticle(id, await resolveContentLang(sp.lang));
  return { title: article?.title ?? (article ? "即时" : undefined) };
}

/** Article detail shared by /posts/[id] and /works/[id]. */
export function ArticlePage({
  section,
  ...props
}: RouteProps & { section: Section }) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-16 pb-32 sm:px-8 lg:pt-24">
      <Suspense fallback={<ArticleSkeleton />}>
        <Article section={section} {...props} />
      </Suspense>
    </main>
  );
}

async function Article({
  params,
  searchParams,
  section,
}: RouteProps & { section: Section }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const requested = await resolveContentLang(sp.lang);
  const [article, views] = await Promise.all([
    getArticle(id, requested),
    getArticleViews(id),
  ]);
  if (!article) notFound();
  // Canonical section: essays / novels under /works, the rest under /posts.
  if (sectionOf(article.type) !== section)
    redirect(articleHref(article, article.language));

  const isShort = article.type === "short";
  const fontClass = section === "posts" ? "font-short" : "font-prose";
  const htmlLang = article.language === "en" ? "en" : "zh-CN";
  const date = dateParts(article.firstPublishedAt);
  const novel = article.position
    ? await getNovel(article.position.novelId)
    : null;
  const back =
    section === "posts"
      ? { href: "/posts", label: "post.backToList" as const }
      : article.position
        ? {
            href: novelHref(article.position.novelId),
            label: "works.backToToc" as const,
          }
        : { href: "/works#essays", label: "works.backToWorks" as const };

  return (
    <article className="relative grid gap-y-6 lg:grid-cols-12 lg:gap-x-8">
      <aside className="lg:col-span-2">
        <p className="font-mono text-[12px] leading-[1.9] tracking-[0.04em] text-ink-tertiary">
          {section === "posts" ? (
            <>
              <Crumb href="/posts" index="01" label={<T k="nav.posts" />} />
              <Sep />
              {date.year}
              <Sep />
              {date.month}
            </>
          ) : (
            <>
              <Crumb href="/works" index="02" label={<T k="nav.works" />} />
              <Sep />
              {article.position ? (
                <>
                  <Link
                    href={novelHref(article.position.novelId)}
                    className="font-ui-sm transition-colors duration-[120ms] hover:text-accent"
                  >
                    {novel ? (
                      novelTitle(novel, article.language)
                    ) : (
                      <T k="type.novel" />
                    )}
                  </Link>
                  <Sep />
                  <ChapterLabel
                    volume={article.position.volume}
                    chapter={article.position.chapter}
                  />
                </>
              ) : (
                <>
                  <Link
                    href="/works#essays"
                    className="transition-colors duration-[120ms] hover:text-accent"
                  >
                    <T k="type.essay" />
                  </Link>
                  <Sep />
                  {date.year}
                </>
              )}
            </>
          )}
        </p>
      </aside>

      <div className="min-w-0 lg:col-span-7">
        <header className="border-b border-rule pb-8">
          <h1
            lang={htmlLang}
            className={`${fontClass} text-[32px] leading-[1.35] font-bold tracking-[-0.01em] text-ink sm:text-[40px]`}
          >
            {article.title ?? <T k="type.short" />}
          </h1>
          <ArticleMeta
            className="mt-5"
            date={article.firstPublishedAt}
            views={views}
            wordCount={article.wordCount}
            readingMinutes={article.readingMinutes}
          >
            {article.tags.map((tag) => (
              <Link
                key={tag}
                href={tagHref(tag)}
                className="transition-colors duration-[120ms] hover:text-accent"
              >
                #{tag}
              </Link>
            ))}
          </ArticleMeta>
          <LanguageSwitch article={article} requested={requested} />
        </header>

        <ReadingGuide
          key={article.id + article.language}
          href={articleHref(article, article.language)}
        />
        <Markdown
          source={article.markdown}
          className={`prose mt-10 max-w-[38em] ${isShort ? "prose-short" : section === "posts" ? "prose-technical" : article.type === "novel" ? "prose-novel" : ""}`}
          lang={htmlLang}
        />

        {article.type === "novel" ? (
          <ChapterNav article={article} />
        ) : (
          <Suspense fallback={null}>
            <Related article={article} lang={requested} />
          </Suspense>
        )}

        <Comments key={article.id} articleId={article.id} />

        <p className="mt-16 border-t border-rule pt-6 text-[14px]">
          <Link
            href={back.href}
            className="text-ink-secondary transition-colors duration-[120ms] hover:text-accent"
          >
            ← <T k={back.label} />
          </Link>
        </p>
      </div>
    </article>
  );
}

function LanguageSwitch({
  article,
  requested,
}: {
  article: ArticleDetail;
  requested: ContentLang;
}) {
  const fellBack = article.language !== requested;
  if (article.availableLanguages.length < 2 && !fellBack) return null;
  return (
    <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-2 text-[13px]">
      {article.availableLanguages.length > 1 && (
        <p className="flex items-baseline gap-2 font-ui-sm text-ink-tertiary">
          <T k="post.languages" />
          {(["zh", "en"] as const)
            .filter((l) => article.availableLanguages.includes(l))
            .map((l) =>
              l === article.language ? (
                <span key={l} aria-current="true" className="text-accent">
                  {CONTENT_LANG_NAMES[l]}
                </span>
              ) : (
                <Link
                  key={l}
                  href={articleHref(article, l)}
                  lang={l === "en" ? "en" : "zh-CN"}
                  className="text-ink-secondary underline decoration-rule underline-offset-4 transition-colors duration-[120ms] hover:text-accent hover:decoration-accent"
                >
                  {CONTENT_LANG_NAMES[l]}
                </Link>
              ),
            )}
        </p>
      )}
      {fellBack && (
        <p className="font-ui-sm text-ink-tertiary">
          <T k="post.fallbackNotice" />
        </p>
      )}
    </div>
  );
}

function ChapterNav({ article }: { article: ArticleDetail }) {
  if (!article.previousChapterId && !article.nextChapterId) return null;
  const link = (id: string) =>
    articleHref({ id, type: article.type }, article.language);
  return (
    <nav className="mt-16 grid grid-cols-2 gap-8 border-t border-rule pt-6 text-[14px]">
      <div>
        {article.previousChapterId && (
          <Link
            href={link(article.previousChapterId)}
            className="text-ink-secondary transition-colors hover:text-accent"
          >
            ← <T k="post.prevChapter" />
          </Link>
        )}
      </div>
      <div className="text-right">
        {article.nextChapterId && (
          <Link
            href={link(article.nextChapterId)}
            className="text-ink-secondary transition-colors hover:text-accent"
          >
            <T k="post.nextChapter" /> →
          </Link>
        )}
      </div>
    </nav>
  );
}

function Crumb({
  href,
  index,
  label,
}: {
  href: string;
  index: string;
  label: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="transition-colors duration-[120ms] hover:text-accent"
    >
      <span className="text-accent">{index}</span> {label}
    </Link>
  );
}

function Sep() {
  return <span className="mx-2 text-rule">/</span>;
}

function ArticleSkeleton() {
  return (
    <div aria-hidden className="grid lg:grid-cols-12 lg:gap-x-8">
      <div className="space-y-6 lg:col-span-7 lg:col-start-3">
        <div className="breath h-px w-2/3 bg-rule" />
        <div className="breath h-px w-1/3 bg-rule" />
        <div className="breath mt-12 h-px w-full bg-rule" />
        <div className="breath h-px w-11/12 bg-rule" />
        <div className="breath h-px w-4/5 bg-rule" />
      </div>
    </div>
  );
}

async function Related({
  article,
  lang,
}: {
  article: ArticleDetail;
  lang: ContentLang;
}) {
  const entries = (await getArchive(lang))?.filter(
    (item) =>
      item.type !== "novel" && sectionOf(item.type) === sectionOf(article.type),
  );
  if (!entries) return null;
  const index = entries.findIndex((item) => item.id === article.id);
  if (index < 0 || entries.length < 2) return null;
  const older = entries[index + 1],
    newer = entries[index - 1];
  return (
    <nav className="mt-14 grid grid-cols-2 gap-6 border-t border-rule pt-6 text-[15px]">
      {older && (
        <Link className="ink-link" href={articleHref(older, lang)}>
          <span className="mb-2 block text-[13px] text-ink-secondary">
            ← <T k="post.prev" />
          </span>
          {older.title ?? <T k="type.short" />}
        </Link>
      )}
      {newer && (
        <Link
          className="ink-link col-start-2 text-right"
          href={articleHref(newer, lang)}
        >
          <span className="mb-2 block text-[13px] text-ink-secondary">
            <T k="post.next" /> →
          </span>
          {newer.title ?? <T k="type.short" />}
        </Link>
      )}
    </nav>
  );
}
