import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { SiteSettings } from "../../build/generated/prisma/client.mjs";
import { adminSecurity } from "../articles/contract.mjs";
import { AuthHttpError, errorResponse } from "../auth/contract.mjs";
import type { ServerConfig } from "../config.mjs";
import type { Database } from "../database.mjs";
import { isPublicWebUrl } from "../public-web-url.mjs";

const settingsResponse = Type.Object({
  blogName: Type.String(), ownerName: Type.String(),
  avatarUrl: Type.Union([Type.String(), Type.Null()]),
  introductionMarkdown: Type.String(), aboutMarkdown: Type.String(),
});
const markdown = Type.String({ maxLength: 250000, pattern: "^[^\\x00]*$" });
const settingsBody = Type.Object({
  blogName: Type.Optional(Type.String({ minLength: 1, maxLength: 120, pattern: "^[^\\x00-\\x1f\\x7f]*$" })),
  ownerName: Type.Optional(Type.String({ maxLength: 120, pattern: "^[^\\x00-\\x1f\\x7f]*$" })),
  avatarUrl: Type.Optional(Type.Union([Type.String({ maxLength: 2048, pattern: "^[^\\x00-\\x1f\\x7f]*$" }), Type.Null()])),
  introductionMarkdown: Type.Optional(markdown),
  aboutMarkdown: Type.Optional(markdown),
}, { minProperties: 1, additionalProperties: false });

function settingsDto(row: SiteSettings, config: ServerConfig) {
  return {
    blogName: row.blogName ?? config.home.blogName,
    ownerName: row.ownerName ?? config.home.ownerName,
    avatarUrl: (row.avatarUrl ?? config.ownerAvatarUrl) || null,
    introductionMarkdown: row.introductionMarkdown ?? config.home.introductionMarkdown,
    aboutMarkdown: row.aboutMarkdown ?? config.aboutMarkdown,
  };
}

export async function readBlogName(database: Database, config: ServerConfig) {
  const row = await database.siteSettings.findUniqueOrThrow({ where: { id: 1 }, select: { blogName: true } });
  return row.blogName ?? config.home.blogName;
}

export function registerAdminSiteRoutes(app: FastifyInstance, config: ServerConfig, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const admin = { tags: ["Site"], security: adminSecurity };
  const response = { 200: settingsResponse, 401: errorResponse, 500: errorResponse };
  server.get("/site/settings", {
    schema: { ...admin, summary: "Get effective site settings", response },
  }, async () => settingsDto(await database.siteSettings.findUniqueOrThrow({ where: { id: 1 } }), config));

  server.put("/site/settings", {
    bodyLimit: 4 * 1024 * 1024,
    schema: {
      ...admin, summary: "Update only the supplied site settings", body: settingsBody,
      response: { ...response, 400: errorResponse, 403: errorResponse, 413: errorResponse, 415: errorResponse },
    },
  }, async ({ body }) => {
    const blogName = body.blogName?.trim();
    if (blogName === "") throw new AuthHttpError(400, "INVALID_REQUEST", "Blog name cannot be blank.");
    // NULL in storage means inherit the environment. An empty override clears the avatar.
    const avatarUrl = body.avatarUrl === null ? "" : body.avatarUrl?.trim();
    if (avatarUrl && !isPublicWebUrl(avatarUrl)) {
      throw new AuthHttpError(400, "INVALID_REQUEST", "Use a same-origin path or an HTTPS avatar URL.");
    }
    const { introductionMarkdown, aboutMarkdown } = body;
    const row = await database.$transaction(async (tx) => {
      let introUpdatedAt: Date | undefined;
      if (introductionMarkdown !== undefined) {
        const [current] = await tx.$queryRaw<Pick<SiteSettings, "introductionMarkdown" | "introUpdatedAt">[]>`
          SELECT "introductionMarkdown", "introUpdatedAt" FROM "SiteSettings" WHERE "id" = 1 FOR UPDATE
        `;
        const previous = current.introductionMarkdown ?? config.home.introductionMarkdown;
        introUpdatedAt = previous === introductionMarkdown
          ? current.introUpdatedAt ?? new Date(config.introUpdatedAt)
          : new Date();
      }
      return tx.siteSettings.update({
        where: { id: 1 },
        data: { blogName, ownerName: body.ownerName?.trim(), avatarUrl, introductionMarkdown, introUpdatedAt, aboutMarkdown },
      });
    }, { isolationLevel: "ReadCommitted" });
    return settingsDto(row, config);
  });
}
