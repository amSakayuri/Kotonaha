import type { ContentLang } from "./i18n";

export type ArticleKind = "short" | "discussion" | "novel" | "essay";
export type Section = "posts" | "works";

/** 即时 / 杂谈 live under 文章 (/posts); 小说 / 散文 under 作品 (/works). */
export function sectionOf(type: ArticleKind): Section {
  return type === "novel" || type === "essay" ? "works" : "posts";
}

export function articleHref(
  article: { id: string; type: ArticleKind },
  lang?: ContentLang,
) {
  const base = `/${sectionOf(article.type)}/${article.id}`;
  return lang ? `${base}?lang=${lang}` : base;
}

export const novelHref = (id: string) => `/works/novels/${id}`;

export const tagHref = (name: string) => `/tags/${encodeURIComponent(name)}`;
