import type { Article, ArticleTranslation, Prisma } from "../../build/generated/prisma/client.mjs";
import type { ArticleLanguage, ArticleType } from "../../build/generated/prisma/enums.mjs";
import type { Database } from "../database.mjs";
import { AuthHttpError } from "../auth/contract.mjs";

export const articleCategories = {
  technical: ["short", "discussion"],
  literary: ["novel", "essay"],
} satisfies Record<string, ArticleType[]>;

export function articleCategory(type: ArticleType) {
  return articleCategories.technical.some((technicalType) => technicalType === type) ? "technical" : "literary";
}

export const publishedTranslations = { publishedAt: { not: null } } satisfies Prisma.ArticleTranslationWhereInput;
export const publicArticle = {
  deletedAt: null,
  firstPublishedAt: { not: null },
  translations: { some: publishedTranslations },
} satisfies Prisma.ArticleWhereInput;
export const articleOrder = [{ date: "desc" }, { id: "desc" }] satisfies Prisma.ArticleOrderByWithRelationInput[];
export const chapterOrder = [{ volume: "asc" }, { chapter: "asc" }] satisfies Prisma.ArticleOrderByWithRelationInput[];
export const publicationOrder = [{ firstPublishedAt: "desc" }, { id: "desc" }] satisfies Prisma.ArticleOrderByWithRelationInput[];

export async function publishedArticleCursor(
  database: Pick<Database, "article">,
  cursor?: string,
): Promise<Pick<Prisma.ArticleFindManyArgs, "cursor" | "skip">> {
  if (!cursor) return {};
  const anchor = await database.article.findFirst({ where: { id: cursor, ...publicArticle }, select: { id: true } });
  if (!anchor) throw new AuthHttpError(400, "INVALID_CURSOR", "The post cursor no longer refers to a published article.");
  return { cursor: { id: anchor.id }, skip: 1 };
}

export function pagination(query: { page?: string; limit?: string }) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  return { page, limit, take: limit, skip: (page - 1) * limit };
}

export function articleNotFound() {
  return new AuthHttpError(404, "NOT_FOUND", "Article or translation not found.");
}

export function articleMetadata(article: Article) {
  const { id, type, date, tags, novelId, volume, chapter, firstPublishedAt } = article;
  return {
    id, type, date: date.toISOString(), tags,
    position: novelId && volume !== null && chapter !== null ? { novelId, volume, chapter } : null,
    firstPublishedAt: firstPublishedAt?.toISOString() ?? null,
  };
}

export function adminMetadata(article: Article & { translations: Pick<ArticleTranslation, "publishedAt">[] }) {
  const metadata = articleMetadata(article);
  // Drafts hide the original release date retained for RSS ordering and email deduplication.
  if (!article.translations.some((translation) => translation.publishedAt)) metadata.firstPublishedAt = null;
  return metadata;
}

export function adminArticleDto(article: Article & { translations: ArticleTranslation[] }) {
  return { ...adminMetadata(article), translations: article.translations.map(translationDto) };
}

export function translationDto(translation: ArticleTranslation) {
  return {
    language: translation.language,
    title: translation.title,
    markdown: translation.markdown,
    scheduledAt: translation.scheduledAt?.toISOString() ?? null,
    publishedAt: translation.publishedAt?.toISOString() ?? null,
  };
}

export function selectPublishedTranslation<T extends Pick<ArticleTranslation, "language">>(
  translations: T[],
  requested: ArticleLanguage,
) {
  const translation = translations.find(({ language }) => language === requested) ?? translations[0];
  if (!translation) throw articleNotFound();
  return translation;
}

export function localizeArticle<T extends Pick<ArticleTranslation, "language" | "title">>(
  article: Article & { translations: T[] },
  requested: ArticleLanguage,
) {
  const translation = selectPublishedTranslation(article.translations, requested);
  const summary = {
    ...articleMetadata(article),
    firstPublishedAt: article.firstPublishedAt!.toISOString(),
    title: translation.title,
    language: translation.language,
    availableLanguages: article.translations.map(({ language }) => language),
  };
  return { summary, translation };
}

export function positionFields(type: ArticleType, position?: { novelId: string; volume: number; chapter: number } | null) {
  if ((type === "novel") !== Boolean(position)) {
    throw new AuthHttpError(400, "INVALID_CHAPTER_POSITION", "Only novel chapters require a novel, volume and chapter position.");
  }
  return { novelId: position?.novelId ?? null, volume: position?.volume ?? null, chapter: position?.chapter ?? null };
}

export async function chapterNeighbors(database: Database, article: Article) {
  const { novelId, volume, chapter } = article;
  if (!novelId || volume === null || chapter === null) return { previousChapterId: null, nextChapterId: null };
  const [previous, next] = await Promise.all([
    database.article.findFirst({
      where: { ...publicArticle, novelId, OR: [{ volume: { lt: volume } }, { volume, chapter: { lt: chapter } }] },
      orderBy: [{ volume: "desc" }, { chapter: "desc" }],
      select: { id: true },
    }),
    database.article.findFirst({
      where: { ...publicArticle, novelId, OR: [{ volume: { gt: volume } }, { volume, chapter: { gt: chapter } }] },
      orderBy: [{ volume: "asc" }, { chapter: "asc" }],
      select: { id: true },
    }),
  ]);
  return { previousChapterId: previous?.id ?? null, nextChapterId: next?.id ?? null };
}

export async function lockArticle(transaction: Prisma.TransactionClient, id: string, trashed = false) {
  const rows = await transaction.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Article" WHERE "id" = ${id}::uuid AND ("deletedAt" IS NOT NULL) = ${trashed} FOR UPDATE
  `;
  if (!rows.length) throw articleNotFound();
}

export async function unpublishArticle(database: Database, id: string, language?: ArticleLanguage) {
  return database.$transaction(async (transaction) => {
    await lockArticle(transaction, id);
    const updated = await transaction.articleTranslation.updateMany({
      where: { articleId: id, language },
      data: { publishedAt: null, scheduledAt: null },
    });
    if (updated.count) {
      await transaction.articleDelivery.deleteMany({ where: { articleId: id, language, sentAt: null } });
    }
    const article = await transaction.article.findUniqueOrThrow({
      where: { id }, include: { translations: { orderBy: { language: "asc" } } },
    });
    if (language && !article.translations.some((item) => item.language === language)) throw articleNotFound();
    return adminArticleDto(article);
  });
}

export async function publishTranslation(database: Database, id: string, language: ArticleLanguage, due?: Date) {
  return database.$transaction(async (transaction) => {
    await lockArticle(transaction, id);
    const key = { articleId_language: { articleId: id, language } };
    const translation = await transaction.articleTranslation.findUnique({ where: key, include: { article: true } });
    if (!translation) throw articleNotFound();
    if (due && (translation.scheduledAt?.getTime() !== due.getTime() || due > new Date())) return translationDto(translation);
    if (translation.publishedAt) return translationDto(translation);

    const now = new Date();
    await transaction.articleTranslation.updateMany({
      where: { articleId: id, language, publishedAt: null }, data: { publishedAt: now, scheduledAt: null },
    });
    const first = await transaction.article.updateMany({
      where: { id, firstPublishedAt: null }, data: { firstPublishedAt: now },
    });
    if (first.count) {
      const category = articleCategory(translation.article.type);
      await transaction.$executeRaw`
        INSERT INTO "ArticleDelivery" ("articleId", "subscriberId", "language", "email", "category")
        SELECT ${id}::uuid, "id", ${language}::"ArticleLanguage", "email", "category"
        FROM "EmailSubscription"
        WHERE "category" = ${category}::"SubscriptionCategory" AND "confirmedAt" IS NOT NULL
        FOR SHARE
        ON CONFLICT DO NOTHING
      `;
    }
    return translationDto(await transaction.articleTranslation.findUniqueOrThrow({ where: key }));
  });
}
