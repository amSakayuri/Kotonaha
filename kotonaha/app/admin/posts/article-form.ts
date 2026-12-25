import type { ContentLang } from "@/lib/i18n";
import type { ArticleKind } from "@/lib/routes";
import type { Article, Translation } from "./api";

export type Draft = { title: string; markdown: string };
export type Fields = {
  type: ArticleKind;
  date: string;
  tags: string[];
  novelId: string;
  volume: string;
  chapter: string;
};

export function fieldsFor(article?: Article): Fields {
  const date = new Date(article?.date ?? Date.now())
    .toLocaleString("sv-SE", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
    .replace(" ", "T");
  return {
    type: article?.type ?? "discussion",
    date,
    tags: article?.tags ?? [],
    novelId: article?.position?.novelId ?? "",
    volume: String(article?.position?.volume ?? 1),
    chapter: String(article?.position?.chapter ?? 1),
  };
}

export function draftFor(
  article: Article | undefined,
  lang: ContentLang,
): Draft {
  const translation = article?.translations.find((t) => t.language === lang);
  return {
    title: translation?.title ?? "",
    markdown: translation?.markdown ?? "",
  };
}

export function withTranslation(
  article: Article,
  translation: Translation,
): Article {
  return {
    ...article,
    firstPublishedAt: article.firstPublishedAt ?? translation.publishedAt,
    translations: [
      ...article.translations.filter(
        (item) => item.language !== translation.language,
      ),
      translation,
    ],
  };
}

export function metadata(fields: Fields, article?: Article) {
  const { date, tags, type, novelId, volume, chapter } = fields;
  return {
    date:
      article && date === fieldsFor(article).date
        ? article.date
        : new Date(date + ":00+08:00").toISOString(),
    tags,
    position:
      type === "novel"
        ? { novelId, volume: Number(volume), chapter: Number(chapter) }
        : null,
  };
}

function validIndex(value: string) {
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 1000000;
}

export function validate(fields: Fields, draft: Draft) {
  if (!fields.date || !Number.isFinite(Date.parse(fields.date + ":00+08:00")))
    return "请选择有效的文章日期。";
  if (fields.type === "novel") {
    if (!fields.novelId) return "请选择所属小说，或先新建一部小说。";
    if (!validIndex(fields.volume) || !validIndex(fields.chapter))
      return "卷号和章号须为 1 至 1000000 的整数。";
  }
  if (fields.tags.length > 30) return "最多添加 30 个标签。";
  if (fields.tags.some((tag) => [...tag].length > 60))
    return "单个标签不能超过 60 个字符。";
  if (fields.type !== "short" && !draft.title.trim()) return "请填写文章标题。";
  if ([...draft.title.trim()].length > 240) return "标题不能超过 240 个字符。";
  if (!draft.markdown.trim()) return "请填写当前语言的正文。";
  if ([...draft.markdown].length > 250000)
    return "正文不能超过 250000 个字符。";
}
