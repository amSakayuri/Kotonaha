import multipart from "@fastify/multipart";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyInstance } from "fastify";
import type { ImageAsset, Prisma } from "../../build/generated/prisma/client.mjs";
import { adminErrors, adminSecurity, id, pageQuery, publicErrors } from "../articles/contract.mjs";
import { pagination } from "../articles/service.mjs";
import { AuthHttpError } from "../auth/contract.mjs";
import type { ServerConfig } from "../config.mjs";
import type { Database } from "../database.mjs";
import { imageTypes, readUpload } from "./upload.mjs";

const tags = ["Assets"];
const params = Type.Object({ id });
const asset = Type.Object({
  id, name: Type.String(), url: Type.String(), mimeType: Type.String(),
  size: Type.Integer(), createdAt: Type.String({ format: "date-time" }), usageCount: Type.Integer(),
});
const select = { id: true, name: true, mimeType: true, size: true, createdAt: true } as const;

function dto(row: Omit<ImageAsset, "content">, usageCount: number) {
  return { ...row, url: "/api/v1/assets/" + row.id, createdAt: row.createdAt.toISOString(), usageCount };
}

// Count each source field once per image, including unpublished translations and environment defaults.
async function usages(tx: Prisma.TransactionClient, config: ServerConfig, ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const rows = await tx.$queryRaw<{ id: string; count: number }[]>`
    WITH sources(value) AS (
      SELECT "markdown" FROM "ArticleTranslation"
      UNION ALL SELECT "snapshot"::text FROM "ArticleVersion"
      UNION ALL SELECT "avatar" FROM "FriendLink"
      UNION ALL SELECT "logoUrl" FROM "Project"
      UNION ALL SELECT "coverImageUrl" FROM "Project"
      UNION ALL SELECT COALESCE("avatarUrl", ${config.ownerAvatarUrl ?? ""}) FROM "SiteSettings"
      UNION ALL SELECT COALESCE("aboutMarkdown", ${config.aboutMarkdown}) FROM "SiteSettings"
      UNION ALL SELECT COALESCE("introductionMarkdown", ${config.home.introductionMarkdown}) FROM "SiteSettings"
    )
    SELECT refs.id, count(*)::int AS count FROM sources
    CROSS JOIN LATERAL (
      SELECT DISTINCT lower(m[1]) AS id
      FROM regexp_matches(value, '/api/v1/assets/([0-9a-fA-F-]{36})', 'g') AS m
    ) refs
    WHERE refs.id = ANY(${ids}::text[]) GROUP BY refs.id
  `;
  return new Map(rows.map(row => [row.id, row.count]));
}

export function registerPublicAssets(app: FastifyInstance, database: Database) {
  app.withTypeProvider<TypeBoxTypeProvider>().get("/assets/:id", {
    schema: {
      tags, params, summary: "Read a public image",
      response: {
        200: {
          description: "Original image bytes",
          content: Object.fromEntries(imageTypes.map(type => [type, { schema: Type.Unsafe<Buffer>({ type: "string", format: "binary" }) }])),
        },
        ...publicErrors,
      },
    },
  }, async ({ params }, reply) => {
    const row = await database.imageAsset.findUnique({
      where: { id: params.id }, select: { content: true, mimeType: true },
    });
    if (!row) throw new AuthHttpError(404, "NOT_FOUND", "Image not found.");
    return reply.header("X-Content-Type-Options", "nosniff").header("Cache-Control", "public, max-age=300")
      .type(row.mimeType).send(Buffer.from(row.content));
  });
}

export async function registerAdminAssets(app: FastifyInstance, database: Database, config: ServerConfig) {
  await app.register(multipart);
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const admin = { tags, security: adminSecurity };
  server.get("/assets", {
    schema: {
      ...admin, summary: "Search images by filename",
      querystring: Type.Object({
        ...pageQuery.properties, q: Type.Optional(Type.String({ maxLength: 255, pattern: "^[^\\x00]*$" })),
      }, { additionalProperties: false }),
      response: {
        200: Type.Object({ items: Type.Array(asset), page: Type.Integer(), limit: Type.Integer(), total: Type.Integer() }),
        ...adminErrors,
      },
    },
  }, async ({ query }) => {
    const { page, limit, skip, take } = pagination(query);
    const term = query.q?.trim().replace(/[\\%_]/g, "\\$&");
    const where = term ? { name: { contains: term, mode: "insensitive" as const } } : {};
    return database.$transaction(async tx => {
      const rows = await tx.imageAsset.findMany({
        where, select, skip, take, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      const total = await tx.imageAsset.count({ where });
      const counts = await usages(tx, config, rows.map(row => row.id));
      return { page, limit, total, items: rows.map(row => dto(row, counts.get(row.id) ?? 0)) };
    }, { isolationLevel: "RepeatableRead" });
  });

  server.post("/assets", {
    config: {
      swaggerTransform: ({ schema, url }) => ({
        url, schema: { ...schema, body: Type.Object({ file: Type.String({ format: "binary" }) }) },
      }),
    },
    schema: {
      ...admin, summary: "Upload one image (maximum 10 MiB)", consumes: ["multipart/form-data"],
      response: { 201: asset, ...adminErrors },
    },
  }, async (request, reply) => {
    const data = await readUpload(request);
    const row = await database.imageAsset.create({ data, select });
    return reply.code(201).send(dto(row, 0));
  });

  server.delete("/assets/:id", {
    schema: {
      ...admin, params, summary: "Delete an unreferenced image", response: { 204: Type.Null(), ...adminErrors },
    },
  }, async ({ params }, reply) => {
    await database.$transaction(async tx => {
      // Wait for concurrent edits before the final reference check.
      await tx.$executeRaw`LOCK TABLE "ArticleVersion", "ArticleTranslation", "Project", "FriendLink", "SiteSettings" IN SHARE MODE`;
      const key = params.id.toLowerCase();
      if ((await usages(tx, config, [key])).has(key)) {
        throw new AuthHttpError(409, "CONFLICT", "Image is still in use.");
      }
      await tx.imageAsset.delete({ where: { id: key }, select: { id: true } });
    }, { isolationLevel: "ReadCommitted" });
    return reply.code(204).send(null);
  });
}
