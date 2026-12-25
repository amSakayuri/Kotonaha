import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { Database } from "../database.mjs";
import type { ServerConfig } from "../config.mjs";
import type { ArticleLanguage, SubscriptionCategory } from "../../build/generated/prisma/enums.mjs";
import { category, languageQuery, publicErrors } from "../articles/contract.mjs";
import { articleCategories, articleCategory, localizeArticle, publicArticle, publicationOrder, publishedTranslations } from "../articles/service.mjs";
import { articleLink } from "./links.mjs";
import { readBlogName } from "../landing/settings.mjs";

function xml(value: string) {
  return value.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export function registerRssRoutes(app: FastifyInstance, config: ServerConfig, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const response = {
    200: { content: { "application/rss+xml": { schema: Type.String() } } },
    ...publicErrors,
  };
  server.get("/rss/:category", {
    schema: {
      tags: ["Subscriptions"], summary: "Get the public RSS feed for one category",
      params: Type.Object({ category }), querystring: languageQuery, response,
    },
  }, async ({ params, query }, reply) => {
    const feed = await renderFeed(config, database, query.lang ?? "zh", params.category);
    return reply.type("application/rss+xml; charset=utf-8").send(feed);
  });
  server.get("/feed.xml", {
    schema: {
      tags: ["Subscriptions"], summary: "Get the combined public RSS feed", querystring: languageQuery, response,
    },
  }, async ({ query }, reply) => {
    const feed = await renderFeed(config, database, query.lang ?? "zh");
    return reply.type("application/rss+xml; charset=utf-8").send(feed);
  });
}

async function renderFeed(config: ServerConfig, database: Database, language: ArticleLanguage, category?: SubscriptionCategory) {
  const articles = await database.article.findMany({
    where: { ...publicArticle, type: category ? { in: articleCategories[category] } : undefined },
    orderBy: publicationOrder,
    take: 50,
    include: { translations: { where: publishedTranslations, orderBy: { language: "asc" } } },
  });
  const items = articles.map((article) => {
    const { summary, translation } = localizeArticle(article, language);
    const link = articleLink(config, articleCategory(article.type), article.id, translation.language);
    return `<item><guid isPermaLink="false">${article.id}</guid><title>${xml(summary.title ?? (translation.language === "en" ? "Short" : "即时"))}</title><link>${xml(link)}</link><pubDate>${new Date(summary.firstPublishedAt).toUTCString()}</pubDate><description>${xml(xml(translation.markdown.slice(0, 500)))}</description></item>`;
  });
  const name = category === "technical" ? "Technical articles" : category === "literary" ? "Literary articles" : "All articles";
  const blogName = await readBlogName(database, config);
  const channel = `<title>${xml(blogName + " · " + name)}</title><link>${xml(config.siteOrigin)}</link><description>${name}</description>`;
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>${channel}${items.join("")}</channel></rss>`;
}
