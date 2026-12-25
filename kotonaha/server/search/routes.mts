import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { language } from "../articles/contract.mjs";
import { publicArticle, publishedTranslations } from "../articles/service.mjs";
import { AuthHttpError, errorResponse } from "../auth/contract.mjs";
import type { ServerConfig } from "../config.mjs";
import type { Database } from "../database.mjs";
import { postSummary, summarizePost } from "../landing/post-summary.mjs";
import { MeilisearchClient } from "./meilisearch.mjs";
import { searchPublishedArticles } from "./postgres.mjs";

const unavailable = () => new AuthHttpError(503, "SEARCH_UNAVAILABLE", "Article search is currently unavailable.");
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerSearchRoutes(app: FastifyInstance, config: ServerConfig, database: Database) {
  const search = config.search ? new MeilisearchClient(config.search) : null;
  app.withTypeProvider<TypeBoxTypeProvider>().get("/search", {
    schema: {
      tags: ["Articles"], summary: "Find published articles by title, tag, or Markdown text",
      querystring: Type.Object({
        q: Type.String({ minLength: 1, maxLength: 200, pattern: "\\S" }),
        lang: Type.Optional(language),
        limit: Type.Optional(Type.String({ pattern: "^(?:[1-9]|[1-4][0-9]|50)$", default: "20" })),
        offset: Type.Optional(Type.String({ pattern: "^(?:0|[1-9][0-9]{0,2})$", default: "0" })),
      }, { additionalProperties: false }),
      response: {
        200: Type.Object({
          items: Type.Array(postSummary),
          limit: Type.Integer(), offset: Type.Integer(), estimatedTotal: Type.Integer({ minimum: 0 }),
        }),
        400: errorResponse, 500: errorResponse, 503: errorResponse,
      },
    },
  }, async ({ query }) => {
    const limit = Number(query.limit ?? 20);
    const offset = Number(query.offset ?? 0);
    const q = query.q.trim();
    const results = search
      ? await search.search(q, limit, offset).catch(() => { throw unavailable(); })
      : await searchPublishedArticles(database, q, limit, offset);
    const ids = [...new Set(results.hits.map(({ id }) => id).filter((id) => uuidPattern.test(id)))];
    if (!ids.length) return { items: [], limit, offset, estimatedTotal: results.estimatedTotalHits };
    const articles = await database.article.findMany({
      where: { ...publicArticle, id: { in: ids } },
      include: { translations: { where: publishedTranslations, orderBy: { language: "asc" } } },
    });
    const byId = new Map(articles.map((article) => [article.id, article]));
    const items = ids.flatMap((id) => {
      const article = byId.get(id);
      return article ? [summarizePost(article, query.lang ?? "zh")] : [];
    });
    return { items, limit, offset, estimatedTotal: results.estimatedTotalHits };
  });
}
