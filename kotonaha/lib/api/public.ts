import "server-only";
import { cacheLife } from "next/cache";
import type { ContentLang } from "@/lib/i18n";

/*
 * Public content API client (server-side).
 * Endpoints: docs/api/home.md, docs/api/articles.md. On any failure callers
 * receive `null` and render an "unavailable" state.
 */

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:3001";

export type HomeInfo = {
  blogName: string;
  ownerName: string;
  introductionMarkdown: string;
};

export type SiteIntro = {
  /** Markdown source (CommonMark + GFM). */
  markdown: string;
  updatedAt: string;
};

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_ORIGIN}${path}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getHomeInfo() {
  "use cache";
  cacheLife("minutes");
  const home = await getJson<HomeInfo>("/api/v1/home");
  return {
    blogName: home?.blogName?.trim() || "Blog",
    ownerName: home?.ownerName ?? "",
    introductionMarkdown: home?.introductionMarkdown ?? "",
  };
}

export async function getSiteIntro() {
  "use cache";
  cacheLife("minutes");
  return getJson<SiteIntro>("/api/v1/site/intro");
}

/* ── Articles (docs/api/articles.md, docs/api/reader-statistics.md) ───────── */

export type ArticleType = "short" | "discussion" | "novel" | "essay";

export type ArticleSummary = {
  id: string;
  type: ArticleType;
  date: string;
  tags: string[];
  position: { novelId: string; volume: number; chapter: number } | null;
  firstPublishedAt: string;
  title: string | null;
  language: ContentLang;
  availableLanguages: ContentLang[];
  /** Plain-text summary (≤160 chars), same rules as /posts. */
  summary: string | null;
  wordCount: number;
  readingMinutes: number;
};

/** List item of GET /articles. */
export type ArticleListItem = ArticleSummary & {
  /** Decimal string to avoid precision loss. */
  viewCount: string;
};

export type ArticleDetail = ArticleSummary & {
  markdown: string;
  translationPublishedAt: string;
  previousChapterId: string | null;
  nextChapterId: string | null;
};

export type NumberedPage<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
};

export async function getArticles(params: {
  lang: ContentLang;
  page: number;
  limit: number;
  type?: ArticleType;
  novelId?: string;
  /** technical = 即时 + 杂谈, literary = 小说 + 散文 */
  category?: "technical" | "literary";
  /** Exact tag match (1–60 chars). */
  tag?: string;
}) {
  "use cache";
  cacheLife("minutes");
  const qs = new URLSearchParams({
    lang: params.lang,
    page: String(params.page),
    limit: String(params.limit),
  });
  if (params.type) qs.set("type", params.type);
  if (params.category) qs.set("category", params.category);
  if (params.tag) qs.set("tag", params.tag);
  if (params.novelId) {
    if (!UUID.test(params.novelId)) return null;
    qs.set("novelId", params.novelId);
  }
  return getJson<NumberedPage<ArticleListItem>>(`/api/v1/articles?${qs}`);
}

/**
 * Page through the API for the tag and year indexes.
 * Fail the index if a page is missing, so counts are never silently truncated.
 */
export async function getAllArticles(
  lang: ContentLang,
  category?: "technical",
) {
  "use cache";
  cacheLife("minutes");
  const items: ArticleListItem[] = [];
  for (let page = 1; page <= 10000; page++) {
    const data = await getArticles({ lang, category, page, limit: 100 });
    if (!data) return null;
    items.push(...data.items);
    if (page * data.limit >= data.total) return items;
  }
  return null;
}

export async function getArticle(id: string, lang: ContentLang) {
  "use cache";
  cacheLife("minutes");
  if (!UUID.test(id)) return null;
  return getJson<ArticleDetail>(`/api/v1/articles/${id}?lang=${lang}`);
}

/** View counts change constantly; cache briefly only to collapse bursts. */
export async function getArticleViews(id: string) {
  "use cache";
  cacheLife("seconds");
  if (!UUID.test(id)) return null;
  const data = await getJson<{ articleId: string; viewCount: string }>(
    `/api/v1/articles/${id}/views`,
  );
  return data?.viewCount ?? null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ── Novels ───────────────────────────────────────────────────────────── */

export type Novel = {
  id: string;
  titleZh: string;
  titleEn: string | null;
  /** Plain-text synopsis. */
  description: string | null;
  /** Published chapters (bilingual chapters count once). */
  chapterCount: number;
  firstChapterId: string;
  latestChapterAt: string;
};

export async function getNovels(page: number, limit: number) {
  "use cache";
  cacheLife("minutes");
  return getJson<NumberedPage<Novel>>(
    `/api/v1/novels?page=${page}&limit=${limit}`,
  );
}

export async function getNovel(id: string) {
  "use cache";
  cacheLife("minutes");
  if (!UUID.test(id)) return null;
  return getJson<Novel>(`/api/v1/novels/${id}`);
}

/* ── Projects (docs/api/projects.md) ──────────────────────────────────── */

export type FriendLink = {
  id: string;
  name: string;
  url: string;
  description: string;
  avatar: string;
};

export function getFriends(page: number, limit: number) {
  return getJson<NumberedPage<FriendLink>>(
    `/api/v1/friends?page=${page}&limit=${limit}`,
  );
}

export type Project = {
  id: string;
  /** Display name in the requested language (falls back to the other). */
  name: string | null;
  nameZh: string | null;
  nameEn: string | null;
  logoUrl: string;
  description: string;
  coverImageUrl: string;
  projectUrl: string | null;
};

export async function getProjects(
  page: number,
  limit: number,
  lang: ContentLang,
) {
  "use cache";
  cacheLife("minutes");
  return getJson<NumberedPage<Project>>(
    `/api/v1/projects?page=${page}&limit=${limit}&lang=${lang}`,
  );
}

/* ── About page (docs/api/about.md) ───────────────────────────────────── */

export async function getAbout() {
  "use cache";
  cacheLife("minutes");
  return getJson<{ markdown: string }>("/api/v1/site/about");
}

/* ── Subscriptions (docs/api/subscriptions.md) ───────────────────────── */

export type SubscriptionFeed = {
  category: "technical" | "literary";
  articleTypes: ArticleType[];
  rssUrl: string;
};

export async function getSubscriptions(lang: ContentLang) {
  return getJson<{
    allRssUrl: string;
    categories: SubscriptionFeed[];
    emailEnabled: boolean;
  }>(`/api/v1/subscriptions?lang=${lang}`);
}

export async function getAvatar() {
  "use cache";
  cacheLife("minutes");
  return (
    (await getJson<{ avatarUrl: string | null }>("/api/v1/home/avatar"))
      ?.avatarUrl ?? null
  );
}

export type ArchiveEntry = Pick<
  ArticleSummary,
  "id" | "title" | "type" | "firstPublishedAt" | "wordCount"
>;

// The archive is already in publication order. Avoid fetching full excerpts for navigation.
export async function getArchive(lang: ContentLang) {
  "use cache";
  cacheLife("minutes");
  const items: ArchiveEntry[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ lang, limit: "200" });
    if (cursor) query.set("cursor", cursor);
    const batch: { items: ArchiveEntry[]; nextCursor: string | null } | null =
      await getJson("/api/v1/archive?" + query);
    if (!batch || (cursor && batch.nextCursor === cursor)) return null;
    items.push(...batch.items);
    cursor = batch.nextCursor;
  } while (cursor);
  return items;
}

export type SearchResult = {
  id: string;
  title: string;
  summary: string | null;
  publishedAt: string;
  tags: { slug: string; name: string }[];
  wordCount: number;
  readingMinutes: number;
};

export function searchArticles(q: string, lang: ContentLang, page: number) {
  const query = new URLSearchParams({
    q,
    lang,
    limit: "20",
    offset: String((page - 1) * 20),
  });
  return getJson<{ items: SearchResult[]; estimatedTotal: number }>(
    "/api/v1/search?" + query,
  );
}
