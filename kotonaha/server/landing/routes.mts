import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { id } from "../articles/contract.mjs";
import { publicationOrder, publicArticle, publishedArticleCursor, publishedTranslations } from "../articles/service.mjs";
import { errorResponse } from "../auth/contract.mjs";
import type { ServerConfig } from "../config.mjs";
import type { Database } from "../database.mjs";
import { isoDateTime, postSummary, summarizePost } from "./post-summary.mjs";

export function registerLandingRoutes(app: FastifyInstance, config: ServerConfig, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  server.get("/site/intro", {
    schema: {
      tags: ["Home"],
      summary: "Get the public site introduction",
      response: { 200: Type.Object({ markdown: Type.String(), updatedAt: isoDateTime }), 500: errorResponse },
    },
  }, async () => {
    const row = await database.siteSettings.findUniqueOrThrow({
      where: { id: 1 }, select: { introductionMarkdown: true, introUpdatedAt: true },
    });
    return {
      markdown: row.introductionMarkdown ?? config.home.introductionMarkdown,
      updatedAt: row.introUpdatedAt?.toISOString() ?? config.introUpdatedAt,
    };
  });

  server.get("/site/about", {
    schema: {
      tags: ["Site"],
      summary: "Get the public about page Markdown",
      response: {
        200: Type.Object({
          markdown: Type.String({ description: "Raw Markdown for the about page, or an empty string when unset" }),
        }),
        500: errorResponse,
      },
    },
  }, async () => {
    const row = await database.siteSettings.findUniqueOrThrow({ where: { id: 1 }, select: { aboutMarkdown: true } });
    return { markdown: row.aboutMarkdown ?? config.aboutMarkdown };
  });

  server.get("/posts", {
    schema: {
      tags: ["Articles"],
      summary: "List publicly published posts by first publication time",
      querystring: Type.Object({
        limit: Type.Optional(Type.String({ pattern: "^(?:[1-9]|[1-4][0-9]|50)$", default: "10" })),
        cursor: Type.Optional(id),
      }, { additionalProperties: false }),
      response: {
        200: Type.Object({ items: Type.Array(postSummary), nextCursor: Type.Union([id, Type.Null()]) }),
        400: errorResponse, 500: errorResponse,
      },
    },
  }, async ({ query }) => {
    const { cursor } = query;
    const limit = Number(query.limit ?? 10);
    const posts = await database.$transaction(async (transaction) => {
      return transaction.article.findMany({
        where: publicArticle,
        orderBy: publicationOrder,
        ...await publishedArticleCursor(transaction, cursor),
        take: limit + 1,
        include: { translations: { where: publishedTranslations, orderBy: { language: "asc" } } },
      });
    }, { isolationLevel: "RepeatableRead" });
    const page = posts.slice(0, limit);
    const items = page.map((post) => summarizePost(post, "zh"));
    return { items, nextCursor: posts.length > limit ? page.at(-1)!.id : null };
  });
}
