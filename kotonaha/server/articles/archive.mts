import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { errorResponse } from "../auth/contract.mjs";
import type { Database } from "../database.mjs";
import { markdownWordCount } from "../landing/markdown.mjs";
import { articleReadingMetrics, articleType, id, language } from "./contract.mjs";
import {
  publicationOrder, publicArticle, publishedArticleCursor, publishedTranslations, selectPublishedTranslation,
} from "./service.mjs";

const archiveEntry = Type.Object({
  id,
  title: Type.Union([Type.String(), Type.Null()]),
  type: articleType,
  firstPublishedAt: Type.String({ format: "date-time" }),
  wordCount: articleReadingMetrics.wordCount,
});

export function registerArchiveRoute(app: FastifyInstance, database: Database) {
  app.withTypeProvider<TypeBoxTypeProvider>().get("/archive", {
    schema: {
      tags: ["Articles"],
      summary: "List published archive entries with compact metadata",
      querystring: Type.Object({
        lang: Type.Optional(language),
        limit: Type.Optional(Type.String({ pattern: "^(?:[1-9][0-9]?|1[0-9]{2}|200)$", default: "100" })),
        cursor: Type.Optional(id),
      }, { additionalProperties: false }),
      response: {
        200: Type.Object({ items: Type.Array(archiveEntry), nextCursor: Type.Union([id, Type.Null()]) }),
        400: errorResponse,
        500: errorResponse,
      },
    },
  }, async ({ query }) => {
    const limit = Number(query.limit ?? 100);
    const articles = await database.$transaction(async (transaction) => transaction.article.findMany({
      where: publicArticle,
      orderBy: publicationOrder,
      ...await publishedArticleCursor(transaction, query.cursor),
      take: limit + 1,
      select: {
        id: true,
        type: true,
        firstPublishedAt: true,
        translations: {
          where: publishedTranslations,
          select: { language: true, title: true, markdown: true },
        },
      },
    }), { isolationLevel: "RepeatableRead" });
    const page = articles.slice(0, limit);
    const items = page.map((article) => {
      const translation = selectPublishedTranslation(article.translations, query.lang ?? "zh");
      return {
        id: article.id,
        title: translation.title,
        type: article.type,
        firstPublishedAt: article.firstPublishedAt!.toISOString(),
        wordCount: markdownWordCount(translation.markdown, translation.language),
      };
    });
    return { items, nextCursor: articles.length > limit ? page.at(-1)!.id : null };
  });
}
