import { Type } from "@fastify/type-provider-typebox";
import { ArticleLanguage, ArticleType, SubscriptionCategory } from "../../build/generated/prisma/enums.mjs";
import { errorResponse } from "../auth/contract.mjs";

export const language = Type.Enum(ArticleLanguage);
export const articleType = Type.Enum(ArticleType);
export const category = Type.Enum(SubscriptionCategory);
export const id = Type.String({ format: "uuid" });
export const title = Type.String({ minLength: 1, maxLength: 240, pattern: "\\S" });
const date = Type.String({ format: "date-time" });
const nullableDate = Type.Union([date, Type.Null()]);
const nullableTitle = Type.Union([title, Type.Null()]);
const tags = Type.Array(Type.String({ minLength: 1, maxLength: 60, pattern: "^\\S(?:.*\\S)?$" }), { maxItems: 30, uniqueItems: true });
const position = Type.Object({
  novelId: id,
  volume: Type.Integer({ minimum: 1, maximum: 1000000 }),
  chapter: Type.Integer({ minimum: 1, maximum: 1000000 }),
}, { additionalProperties: false });
const nullablePosition = Type.Union([position, Type.Null()]);
const metadata = { date, tags, position: Type.Optional(nullablePosition) };

export const createArticleBody = Type.Object({ type: articleType, ...metadata }, { additionalProperties: false });
export const updateArticleBody = Type.Object(metadata, { additionalProperties: false });
export const translationBody = Type.Object({
  title: Type.Optional(nullableTitle),
  markdown: Type.String({ minLength: 1, maxLength: 250000, pattern: "\\S" }),
}, { additionalProperties: false });
const novelDescription = Type.Union([Type.String({ maxLength: 1000 }), Type.Null()]);
export const novelBody = Type.Object({
  titleZh: title,
  titleEn: Type.Optional(nullableTitle),
  description: Type.Optional(novelDescription),
}, { additionalProperties: false });
const novelFields = { id, titleZh: title, titleEn: nullableTitle, description: novelDescription };
export const novelResponse = Type.Object(novelFields);
export const publicNovelResponse = Type.Object({
  ...novelFields,
  chapterCount: Type.Integer({ minimum: 1 }),
  firstChapterId: id,
  latestChapterAt: date,
});
export const translationResponse = Type.Object({
  language, title: nullableTitle, markdown: Type.String(), scheduledAt: nullableDate, publishedAt: nullableDate,
});
const summaryProperties = {
  id, type: articleType, date, tags, position: nullablePosition, firstPublishedAt: date,
  title: nullableTitle, language, availableLanguages: Type.Array(language),
};
export const articleExcerpt = Type.Union([Type.String(), Type.Null()], {
  description: "Plain-text excerpt of the selected Markdown translation, or null when no prose is available.",
});
export const articleReadingMetrics = {
  wordCount: Type.Integer({
    minimum: 0,
    description: "Chinese: Han characters plus non-Han words and number groups. English: segmented word count.",
  }),
  readingMinutes: Type.Integer({ minimum: 0, description: "Based on the segmented word count at 220 words per minute." }),
};
const articleSummary = Type.Object({
  ...summaryProperties,
  ...articleReadingMetrics,
  summary: articleExcerpt,
  viewCount: Type.String({ pattern: "^(0|[1-9][0-9]*)$", description: "Cumulative reads shared across translations." }),
});
export const articleDetail = Type.Object({
  ...summaryProperties, ...articleReadingMetrics, markdown: Type.String(), translationPublishedAt: date,
  previousChapterId: Type.Union([id, Type.Null()]),
  nextChapterId: Type.Union([id, Type.Null()]),
});
export const adminArticle = Type.Object({
  id, type: articleType, date, tags, position: nullablePosition, firstPublishedAt: nullableDate,
  translations: Type.Array(translationResponse),
});
const paging = {
  page: Type.Optional(Type.String({ pattern: "^(?:[1-9][0-9]{0,3}|10000)$", default: "1" })),
  limit: Type.Optional(Type.String({ pattern: "^(?:[1-9][0-9]?|100)$", default: "20" })),
};
export const articleQuery = Type.Object({
  ...paging,
  lang: Type.Optional(language),
  type: Type.Optional(articleType),
  category: Type.Optional(category),
  tag: Type.Optional(Type.String({ maxLength: 60, minLength: 1 })),
  novelId: Type.Optional(id),
}, { additionalProperties: false });
export const pageQuery = Type.Object(paging, { additionalProperties: false });
export const languageQuery = Type.Object({ lang: Type.Optional(language) }, { additionalProperties: false });
export const articlePage = Type.Object({ items: Type.Array(articleSummary), page: Type.Integer(), limit: Type.Integer(), total: Type.Integer() });
export const adminArticlePage = Type.Object({
  items: Type.Array(Type.Object({
    id, type: articleType, date, tags, position: nullablePosition, firstPublishedAt: nullableDate,
    translations: Type.Array(Type.Object({ language, title: nullableTitle, scheduledAt: nullableDate, publishedAt: nullableDate })),
  })),
  page: Type.Integer(), limit: Type.Integer(), total: Type.Integer(),
});
const novelPagination = { page: Type.Integer(), limit: Type.Integer(), total: Type.Integer() };
export const novelPage = Type.Object({ items: Type.Array(publicNovelResponse), ...novelPagination });
export const adminNovelPage = Type.Object({ items: Type.Array(novelResponse), ...novelPagination });
export const articleParams = Type.Object({ id });
export const translationParams = Type.Object({ id, language });
export const publicErrors = { 400: errorResponse, 404: errorResponse, 500: errorResponse };
export const adminErrors = {
  ...publicErrors, 401: errorResponse, 403: errorResponse, 409: errorResponse, 413: errorResponse, 415: errorResponse,
};
export const adminSecurity = [{ adminSession: [] }];
