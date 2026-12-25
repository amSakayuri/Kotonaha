import { AdminError, request } from "../api";
export { AdminError, request, write } from "../api";
import type { ArticleKind } from "@/lib/routes";
import type { ContentLang } from "@/lib/i18n";
import type { NumberedPage, Novel as PublicNovel } from "@/lib/api/public";

export const kinds: Record<ArticleKind, string> = {
  short: "即时",
  discussion: "杂谈",
  novel: "小说",
  essay: "散文",
};
export const languages = { zh: "中文", en: "英文" } as const;
export type Novel = Pick<
  PublicNovel,
  "id" | "titleZh" | "titleEn" | "description"
>;
export type Translation = {
  language: ContentLang;
  title: string | null;
  markdown: string;
  scheduledAt: string | null;
  publishedAt: string | null;
};
export type Article = {
  id: string;
  type: ArticleKind;
  date: string;
  tags: string[];
  position: { novelId: string; volume: number; chapter: number } | null;
  translations: Translation[];
  firstPublishedAt: string | null;
};
export type Entry = Omit<Article, "translations"> & {
  translations: Omit<Translation, "markdown">[];
};

export function beijingTime(value: string) {
  return new Date(value).toLocaleString("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function articleLabel({ id, type, translations }: Entry) {
  return (
    translations.find((t) => t.language === "zh")?.title ||
    translations.find((t) => t.title)?.title ||
    (type === "short" && translations.length ? "无标题即时" : "未命名文章") +
      " · " +
      id.slice(0, 6)
  );
}

const errors: Record<number, string> = {
  400: "请检查标题、正文、日期和标签。",
  401: "登录已过期，请重新登录后重试。",
  403: "站点不允许当前来源提交更改。",
  404: "找不到文章或小说，请返回列表刷新。",
  409: "这部小说的卷号与章号已被占用，请更换章节位置。",
  413: "内容过大，请缩短后重试。",
};

export function errorMessage(error: unknown) {
  return error instanceof AdminError
    ? (errors[error.status] ?? "服务暂时不可用，请稍后重试。")
    : "请求未完成，请检查网络后重试。";
}

// 管理端没有筛选参数。合并各页摘要后再按标题、语言状态和类型筛选。
export async function readAll<T>(
  path: "articles" | "novels",
  signal: AbortSignal,
) {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const data = await request<NumberedPage<T>>(
      `${path}?limit=100&page=${page}`,
      { signal },
    );
    items.push(...data.items);
    if (page * data.limit >= data.total) return items;
  }
}
