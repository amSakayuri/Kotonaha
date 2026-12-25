import { isDeepStrictEqual } from "node:util";
import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { Database } from "../database.mjs";
import { AuthHttpError } from "../auth/contract.mjs";
import { describeMarkdown } from "../landing/markdown.mjs";
import {
  adminArticle, adminArticlePage, adminErrors, adminNovelPage, adminSecurity, articleDetail, articlePage, articleParams,
  articleQuery, createArticleBody, languageQuery, novelBody, novelPage, novelResponse, pageQuery, publicErrors, publicNovelResponse,
  translationBody, translationParams, translationResponse, updateArticleBody,
} from "./contract.mjs";
import { getPublicNovel, listAdminNovels, listPublicNovels } from "./novels.mjs";
import {
  adminArticleDto, adminMetadata, articleCategories, articleMetadata, articleNotFound, articleOrder,
  chapterNeighbors, chapterOrder, localizeArticle, lockArticle, pagination,
  positionFields, publicArticle, publishedTranslations, publishTranslation, translationDto, unpublishArticle,
} from "./service.mjs";
import { checkpoint, readArticle, registerEditorRoutes, trashArticle } from "./editor.mjs";

const publicTag = ["Articles"];
const adminTag = ["Article administration"];
const translationSummary = { language: true, title: true, publishedAt: true, scheduledAt: true } as const;
const languageOrder = { language: "asc" } as const;

export function registerPublicArticleRoutes(app: FastifyInstance, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  server.get("/articles", {
    schema: { tags: publicTag, querystring: articleQuery, response: { 200: articlePage, ...publicErrors } },
  }, async ({ query }) => {
    const { page, limit, take, skip } = pagination(query);
    const where = {
      ...publicArticle, type: query.type, novelId: query.novelId,
      AND: query.category ? { type: { in: articleCategories[query.category] } } : undefined,
      tags: query.tag ? { has: query.tag } : undefined,
    };
    const [articles, total] = await database.$transaction([
      database.article.findMany({
        where, take, skip,
        orderBy: query.novelId ? chapterOrder : articleOrder,
        include: {
          translations: {
            where: publishedTranslations,
            select: { language: true, title: true, markdown: true },
            orderBy: languageOrder,
          },
        },
      }),
      database.article.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    const items = articles.map((article) => {
      const { summary, translation } = localizeArticle(article, query.lang ?? "zh");
      return {
        ...summary,
        ...describeMarkdown(translation.markdown, translation.language),
        viewCount: article.viewCount.toString(),
      };
    });
    return { items, page, limit, total };
  });
  server.get("/articles/:id", {
    schema: { tags: publicTag, params: articleParams, querystring: languageQuery, response: { 200: articleDetail, ...publicErrors } },
  }, async ({ params, query }) => {
    const article = await database.article.findFirst({
      where: { id: params.id, ...publicArticle },
      include: { translations: { where: publishedTranslations, orderBy: languageOrder } },
    });
    if (!article) throw articleNotFound();
    const { summary, translation } = localizeArticle(article, query.lang ?? "zh");
    const { wordCount, readingMinutes } = describeMarkdown(translation.markdown, translation.language);
    const neighbors = await chapterNeighbors(database, article);
    return {
      ...summary,
      markdown: translation.markdown,
      translationPublishedAt: translation.publishedAt!.toISOString(),
      wordCount,
      readingMinutes,
      ...neighbors,
    };
  });
  server.get("/novels", {
    schema: { tags: publicTag, querystring: pageQuery, response: { 200: novelPage, ...publicErrors } },
  }, async ({ query }) => listPublicNovels(database, query));
  server.get("/novels/:id", {
    schema: { tags: publicTag, params: articleParams, response: { 200: publicNovelResponse, ...publicErrors } },
  }, async ({ params }) => getPublicNovel(database, params.id));
}

export function registerAdminArticleRoutes(app: FastifyInstance, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  registerEditorRoutes(app, database);
  const admin = { tags: adminTag, security: adminSecurity };
  server.get("/articles", {
    schema: { ...admin, querystring: pageQuery, response: { 200: adminArticlePage, ...adminErrors } },
  }, async ({ query }) => {
    const { page, limit, take, skip } = pagination(query);
    const [articles, total] = await database.$transaction([
      database.article.findMany({
        where: { deletedAt: null }, take, skip, orderBy: articleOrder,
        include: { translations: { select: translationSummary, orderBy: languageOrder } },
      }),
      database.article.count({ where: { deletedAt: null } }),
    ], { isolationLevel: "RepeatableRead" });
    const items = articles.map((article) => ({
      ...adminMetadata(article),
      translations: article.translations.map((translation) => ({
        ...translation, scheduledAt: translation.scheduledAt?.toISOString() ?? null, publishedAt: translation.publishedAt?.toISOString() ?? null,
      })),
    }));
    return { items, page, limit, total };
  });
  server.post("/articles", {
    schema: { ...admin, body: createArticleBody, response: { 201: adminArticle, ...adminErrors } },
  }, async ({ body }, reply) => {
    const article = await database.article.create({
      data: { type: body.type, date: new Date(body.date), tags: body.tags, ...positionFields(body.type, body.position) },
    });
    return reply.code(201).send({ ...articleMetadata(article), translations: [] });
  });
  server.get("/articles/:id", {
    schema: { ...admin, params: articleParams, response: { 200: adminArticle, ...adminErrors } },
  }, async ({ params }) => {
    const article = await database.article.findUniqueOrThrow({
      where: { id: params.id, deletedAt: null }, include: { translations: { orderBy: languageOrder } },
    });
    return adminArticleDto(article);
  });
  server.put("/articles/:id", {
    schema: { ...admin, params: articleParams, body: updateArticleBody, response: { 200: adminArticle, ...adminErrors } },
  }, async ({ params, body }) => database.$transaction(async tx => {
    await lockArticle(tx, params.id);
    const current = await readArticle(tx, params.id);
    if (current.date === new Date(body.date).toISOString() && isDeepStrictEqual(current.tags, body.tags) &&
        (body.position === undefined || isDeepStrictEqual(current.position, body.position))) return current;
    await checkpoint(tx, current);
    const positions = body.position === undefined ? {} : positionFields(current.type, body.position);
    const article = await tx.article.update({
      where: { id: params.id }, data: { date: new Date(body.date), tags: body.tags, ...positions },
      include: { translations: { orderBy: languageOrder } },
    });
    return adminArticleDto(article);
  }));
  server.delete("/articles/:id", {
    schema: {
      ...admin, summary: "Move an article to trash", params: articleParams,
      response: { 200: Type.Object({ success: Type.Literal(true) }), ...adminErrors },
    },
  }, async ({ params }) => {
    await trashArticle(database, params.id);
    return { success: true as const };
  });
  server.post("/articles/:id/unpublish", {
    schema: {
      ...admin, summary: "Return all translations to draft", params: articleParams,
      response: { 200: adminArticle, ...adminErrors },
    },
  }, async ({ params }) => unpublishArticle(database, params.id));
  server.post("/articles/:id/translations/:language/unpublish", {
    schema: {
      ...admin, summary: "Return one translation to draft", params: translationParams,
      response: { 200: adminArticle, ...adminErrors },
    },
  }, async ({ params }) => unpublishArticle(database, params.id, params.language));
  server.put("/articles/:id/translations/:language", {
    bodyLimit: 2 * 1024 * 1024,
    schema: { ...admin, params: translationParams, body: translationBody, response: { 200: translationResponse, ...adminErrors } },
  }, async ({ params, body }) => database.$transaction(async tx => {
    await lockArticle(tx, params.id);
    const article = await readArticle(tx, params.id);
    const title = body.title?.trim() || null;
    if (!title && article.type !== "short") throw new AuthHttpError(400, "TITLE_REQUIRED", "This article type requires a title.");
    const current = article.translations.find(t => t.language === params.language);
    if (current && current.title === title && current.markdown === body.markdown) return current;
    await checkpoint(tx, article);
    const translation = await tx.articleTranslation.upsert({
      where: { articleId_language: { articleId: params.id, language: params.language } },
      create: { articleId: params.id, language: params.language, title, markdown: body.markdown },
      update: { title, markdown: body.markdown },
    });
    return translationDto(translation);
  }));
  server.post("/articles/:id/translations/:language/publish", {
    schema: { ...admin, params: translationParams, response: { 200: translationResponse, ...adminErrors } },
  }, async ({ params }) => publishTranslation(database, params.id, params.language));
  server.get("/novels", {
    schema: { ...admin, querystring: pageQuery, response: { 200: adminNovelPage, ...adminErrors } },
  }, async ({ query }) => listAdminNovels(database, query));
  server.post("/novels", {
    bodyLimit: 16 * 1024,
    schema: { ...admin, body: novelBody, response: { 201: novelResponse, ...adminErrors } },
  }, async ({ body }, reply) => reply.code(201).send(await database.novel.create({
    data: {
      titleZh: body.titleZh.trim(),
      titleEn: body.titleEn?.trim() ?? null,
      description: body.description?.trim() || null,
    },
  })));
  server.put("/novels/:id", {
    bodyLimit: 16 * 1024,
    schema: { ...admin, params: articleParams, body: novelBody, response: { 200: novelResponse, ...adminErrors } },
  }, async ({ params, body }) => database.novel.update({
    where: { id: params.id },
    data: {
      titleZh: body.titleZh.trim(),
      titleEn: body.titleEn?.trim() ?? null,
      description: body.description === undefined ? undefined : body.description?.trim() || null,
    },
  }));
}
