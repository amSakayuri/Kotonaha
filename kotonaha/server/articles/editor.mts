import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { ArticleLanguage, Prisma } from "../../build/generated/prisma/client.mjs";
import type { Database } from "../database.mjs";
import { AuthHttpError } from "../auth/contract.mjs";
import {
  adminArticle, adminArticlePage, adminErrors, adminSecurity, articleParams, id, pageQuery,
  translationParams, translationResponse,
} from "./contract.mjs";
import {
  adminArticleDto, adminMetadata, lockArticle, pagination, positionFields, translationDto,
} from "./service.mjs";

const include = { translations: { orderBy: { language: "asc" } } } as const;
const newest = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.ArticleVersionOrderByWithRelationInput[];
const moment = Type.String({ format: "date-time" });
const versionInfo = Type.Object({ id, createdAt: moment });
const versionParams = Type.Object({ id, versionId: id });
const conflict = (message: string) => new AuthHttpError(409, "CONFLICT", message);

export async function readArticle(tx: Prisma.TransactionClient, id: string) {
  return adminArticleDto(await tx.article.findUniqueOrThrow({ where: { id }, include }));
}

// Caller holds the article row lock. Keep the five most recent whole-article snapshots.
export async function checkpoint(tx: Prisma.TransactionClient, snapshot: ReturnType<typeof adminArticleDto>) {
  const articleId = snapshot.id;
  const version = await tx.articleVersion.create({
    data: { articleId, snapshot, createdAt: new Date() }, select: { id: true, createdAt: true },
  });
  const expired = await tx.articleVersion.findMany({
    where: { articleId }, orderBy: newest, skip: 5, select: { id: true },
  });
  if (expired.length) await tx.articleVersion.deleteMany({ where: { id: { in: expired.map(row => row.id) } } });
  return { id: version.id, createdAt: version.createdAt.toISOString() };
}

export async function trashArticle(database: Database, articleId: string) {
  await database.$transaction(async tx => {
    await lockArticle(tx, articleId);
    await tx.articleTranslation.updateMany({ where: { articleId }, data: { publishedAt: null, scheduledAt: null } });
    await tx.articleDelivery.deleteMany({ where: { articleId, sentAt: null } });
    await tx.article.update({ where: { id: articleId }, data: { deletedAt: new Date() } });
  });
}

export function registerEditorRoutes(app: FastifyInstance, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const admin = { tags: ["Article administration"], security: adminSecurity };
  const articleResponse = { 200: adminArticle, ...adminErrors };
  const versions = "/articles/:id/versions";

  server.post(versions, {
    schema: { ...admin, summary: "Snapshot saved content", params: articleParams, response: { 201: versionInfo, ...adminErrors } },
  }, async ({ params }, reply) => {
    const result = await database.$transaction(async tx => {
      await lockArticle(tx, params.id);
      return checkpoint(tx, await readArticle(tx, params.id));
    });
    return reply.code(201).send(result);
  });

  server.get(versions, {
    schema: {
      ...admin, summary: "List the last five snapshots", params: articleParams,
      response: { 200: Type.Object({ items: Type.Array(versionInfo) }), ...adminErrors },
    },
  }, async ({ params }) => {
    const { versions } = await database.article.findUniqueOrThrow({
      where: { id: params.id, deletedAt: null },
      select: { versions: { orderBy: newest, select: { id: true, createdAt: true } } },
    });
    return { items: versions.map(v => ({ id: v.id, createdAt: v.createdAt.toISOString() })) };
  });

  server.get(versions + "/:versionId", {
    schema: { ...admin, summary: "Preview a historical article", params: versionParams, response: articleResponse },
  }, async ({ params }) => {
    const row = await database.articleVersion.findFirstOrThrow({
      where: { id: params.versionId, articleId: params.id, article: { deletedAt: null } },
    });
    return row.snapshot as ReturnType<typeof adminArticleDto>;
  });

  server.post(versions + "/:versionId/restore", {
    schema: { ...admin, summary: "Restore a draft snapshot", params: versionParams, response: articleResponse },
  }, async ({ params }) => database.$transaction(async tx => {
    const articleId = params.id;
    await lockArticle(tx, articleId);
    const row = await tx.articleVersion.findFirstOrThrow({ where: { id: params.versionId, articleId } });
    const saved = row.snapshot as ReturnType<typeof adminArticleDto>;
    if (await tx.articleTranslation.count({ where: { articleId, publishedAt: { not: null } } })) {
      throw conflict("Unpublish the article before restoring a version.");
    }
    await checkpoint(tx, await readArticle(tx, articleId));
    await tx.articleTranslation.deleteMany({ where: { articleId } });
    await tx.article.update({
      where: { id: articleId },
      data: {
        date: new Date(saved.date), tags: saved.tags, ...positionFields(saved.type, saved.position),
        translations: { create: saved.translations.map(({ language, title, markdown }) => ({ language, title, markdown })) },
      },
    });
    return readArticle(tx, articleId);
  }));

  const schedule = "/articles/:id/translations/:language/schedule";
  const scheduleResponse = { 200: translationResponse, ...adminErrors };
  function setSchedule(articleId: string, language: ArticleLanguage, scheduledAt: Date | null) {
    return database.$transaction(async tx => {
      await lockArticle(tx, articleId);
      if (scheduledAt && !(scheduledAt.getTime() > Date.now())) {
        throw new AuthHttpError(400, "INVALID_REQUEST", "Select a future publication time.");
      }
      const where = { articleId_language: { articleId, language } };
      const current = await tx.articleTranslation.findUniqueOrThrow({ where });
      if (current.publishedAt) throw conflict("Only drafts can be scheduled.");
      return translationDto(await tx.articleTranslation.update({ where, data: { scheduledAt } }));
    });
  }
  server.put(schedule, {
    schema: {
      ...admin, summary: "Schedule a draft", params: translationParams,
      body: Type.Object({ scheduledAt: moment }, { additionalProperties: false }), response: scheduleResponse,
    },
  }, async ({ params, body }) => setSchedule(params.id, params.language, new Date(body.scheduledAt)));
  server.delete(schedule, {
    schema: { ...admin, summary: "Cancel scheduled publication", params: translationParams, response: scheduleResponse },
  }, async ({ params }) => setSchedule(params.id, params.language, null));

  const trashItem = Type.Object({ ...adminArticlePage.properties.items.items.properties, deletedAt: moment });
  server.get("/articles/trash", {
    schema: {
      ...admin, summary: "List trashed articles", querystring: pageQuery,
      response: { 200: Type.Object({ ...adminArticlePage.properties, items: Type.Array(trashItem) }), ...adminErrors },
    },
  }, async ({ query }) => {
    const { page, limit, take, skip } = pagination(query);
    const where = { deletedAt: { not: null } };
    const [rows, total] = await database.$transaction([
      database.article.findMany({
        where, take, skip, orderBy: [{ deletedAt: "desc" }, { id: "desc" }],
        include: { translations: { select: { language: true, title: true, publishedAt: true }, orderBy: { language: "asc" } } },
      }),
      database.article.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    const items = rows.map(row => ({
      ...adminMetadata(row), deletedAt: row.deletedAt!.toISOString(),
      translations: row.translations.map(({ language, title }) => ({ language, title, publishedAt: null, scheduledAt: null })),
    }));
    return { items, page, limit, total };
  });

  server.post("/articles/:id/restore", {
    schema: { ...admin, summary: "Restore from trash as draft", params: articleParams, response: articleResponse },
  }, async ({ params }) => adminArticleDto(await database.article.update({
    where: { id: params.id, deletedAt: { not: null } }, data: { deletedAt: null }, include,
  })));

  server.delete("/articles/trash/:id", {
    schema: {
      ...admin, summary: "Permanently delete a trashed article", params: articleParams,
      response: { 200: Type.Object({ success: Type.Literal(true) }), ...adminErrors },
    },
  }, async ({ params }) => {
    await database.article.delete({ where: { id: params.id, deletedAt: { not: null } }, select: { id: true } });
    return { success: true as const };
  });
}
