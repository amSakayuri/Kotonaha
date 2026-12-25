import { Type } from "@fastify/type-provider-typebox";
import type { Article, ArticleTranslation } from "../../build/generated/prisma/client.mjs";
import type { ArticleLanguage } from "../../build/generated/prisma/enums.mjs";
import { articleExcerpt, articleReadingMetrics, id } from "../articles/contract.mjs";
import { localizeArticle } from "../articles/service.mjs";
import { describeMarkdown } from "./markdown.mjs";

export const isoDateTime = Type.String({ format: "date-time" });
export const postSummary = Type.Object({
  id,
  slug: Type.String(),
  title: Type.String(),
  summary: articleExcerpt,
  publishedAt: isoDateTime,
  tags: Type.Array(Type.Object({ slug: Type.String(), name: Type.String() })),
  ...articleReadingMetrics,
});

export function summarizePost(article: Article & { translations: ArticleTranslation[] }, language: ArticleLanguage) {
  const { summary, translation } = localizeArticle(article, language);
  return {
    id: summary.id,
    slug: summary.id,
    title: summary.title ?? (translation.language === "en" ? "Short" : "即时"),
    publishedAt: summary.firstPublishedAt,
    tags: summary.tags.map((name) => ({ slug: Buffer.from(name, "utf8").toString("base64url"), name })),
    ...describeMarkdown(translation.markdown, translation.language),
  };
}
