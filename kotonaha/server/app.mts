import Fastify, { LogController } from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import { Type } from "@fastify/type-provider-typebox";
import { Prisma } from "../build/generated/prisma/client.mjs";
import { adminAuthPath, sessionCookie, type ServerConfig } from "./config.mjs";
import { createAdminAuth } from "./auth/better-auth.mjs";
import { AuthHttpError, errorResponse } from "./auth/contract.mjs";
import { registerAdminAuthRoutes } from "./auth/routes.mjs";
import { createAdminSessionGuard } from "./auth/session-guard.mjs";
import { createDatabase, type Database } from "./database.mjs";
import { registerAdminArticleRoutes, registerPublicArticleRoutes } from "./articles/routes.mjs";
import { registerArchiveRoute } from "./articles/archive.mjs";
import { registerRssRoutes } from "./subscriptions/rss.mjs";
import { registerAdminSubscriptionRoutes, registerSubscriptionRoutes } from "./subscriptions/routes.mjs";
import { registerAdminTrafficRoutes, registerTrafficRoutes } from "./analytics/routes.mjs";
import { registerLandingRoutes } from "./landing/routes.mjs";
import { registerAdminSiteRoutes } from "./landing/settings.mjs";
import { registerSearchRoutes } from "./search/routes.mjs";
import { registerAdminAssets, registerPublicAssets } from "./assets/routes.mjs";
import { registerAdminFriendRoutes, registerPublicFriendRoutes } from "./friends/routes.mjs";
import { registerAdminProjectRoutes, registerPublicProjectRoutes } from "./projects/routes.mjs";

export async function buildServer(config: ServerConfig, database: Database = createDatabase(config.databaseUrl)) {
  const app = Fastify({
    logger: config.production,
    logController: new LogController({ disableRequestLogging: true }),
    trustProxy: config.trustedProxies.length ? config.trustedProxies : false,
    bodyLimit: 4096,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  app.addHook("onClose", async () => database.$disconnect());
  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Route not found." } });
  });
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AuthHttpError) {
      return reply.code(error.statusCode).send({ error: { code: error.code, message: error.message } });
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 400 || status === 413 || status === 415) {
      return reply.code(status).send({ error: { code: "INVALID_REQUEST", message: "Invalid request." } });
    }
    request.log.error({ status, route: request.routeOptions.url }, "Request failed");
    return reply.code(500).send({ error: { code: "INTERNAL_ERROR", message: "An internal error occurred." } });
  });

  await app.register(cors, {
    origin: (origin, done) => done(null, Boolean(origin && config.trustedOrigins.has(origin))),
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type"],
    exposedHeaders: ["Retry-After"],
    strictPreflight: true,
  });
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () => new AuthHttpError(429, "RATE_LIMITED", "Too many requests. Try again later."),
  });
  await app.register(swagger, {
    openapi: {
      openapi: "3.1.0",
      info: { title: "Kotonaha API", version: "1.0.0" },
      components: { securitySchemes: {
        adminSession: {
          type: "apiKey", in: "cookie", name: sessionCookie,
          description: `In HTTPS deployments the cookie name is __Secure-${sessionCookie}.`,
        },
      } },
    },
  });
  app.get("/api/v1/home", {
    schema: {
      tags: ["Home"],
      summary: "Get the public homepage content",
      response: {
        200: Type.Object({
          blogName: Type.String({ description: "Blog name", minLength: 1 }),
          ownerName: Type.String({ description: "Public display name of the blog owner, or an empty string" }),
          introductionMarkdown: Type.String({ description: "Raw Markdown for the homepage introduction, or an empty string" }),
        }),
        500: errorResponse,
      },
    },
  }, async () => {
    const row = await database.siteSettings.findUniqueOrThrow({
      where: { id: 1 }, select: { blogName: true, ownerName: true, introductionMarkdown: true },
    });
    return {
      blogName: row.blogName ?? config.home.blogName,
      ownerName: row.ownerName ?? config.home.ownerName,
      introductionMarkdown: row.introductionMarkdown ?? config.home.introductionMarkdown,
    };
  });
  app.get("/api/v1/home/avatar", {
    schema: {
      tags: ["Home"],
      summary: "Get the blog owner's public avatar URL",
      response: {
        200: Type.Object({
          avatarUrl: Type.Union([Type.String({ minLength: 1 }), Type.Null()], {
            description: "A same-origin image path or an absolute HTTPS image URL, or null when unset",
          }),
        }),
        500: errorResponse,
      },
    },
  }, async () => {
    const row = await database.siteSettings.findUniqueOrThrow({ where: { id: 1 }, select: { avatarUrl: true } });
    return { avatarUrl: (row.avatarUrl ?? config.ownerAvatarUrl) || null };
  });
  const auth = createAdminAuth(config, database);
  await app.register(async (scope) => registerAdminAuthRoutes(scope, config, database, auth), { prefix: adminAuthPath });
  await app.register(async (scope) => {
    registerPublicArticleRoutes(scope, database);
    registerPublicAssets(scope, database);
    registerArchiveRoute(scope, database);
    registerPublicFriendRoutes(scope, database);
    registerPublicProjectRoutes(scope, database);
    registerLandingRoutes(scope, config, database);
    registerSearchRoutes(scope, config, database);
    registerRssRoutes(scope, config, database);
  }, { prefix: "/api/v1" });
  await app.register(async (scope) => registerTrafficRoutes(scope, config, database), { prefix: "/api/v1" });
  await app.register(async (scope) => registerSubscriptionRoutes(scope, config, database), {
    prefix: "/api/v1/subscriptions",
  });
  await app.register(async (scope) => {
    const { requireAdminSession } = createAdminSessionGuard(auth);
    scope.addHook("onRequest", async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      if (request.method !== "GET" && request.method !== "HEAD" &&
          !config.trustedOrigins.has(request.headers.origin ?? "")) {
        throw new AuthHttpError(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed.");
      }
    });
    scope.addHook("preHandler", requireAdminSession);
    scope.setErrorHandler((error) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") throw new AuthHttpError(409, "CONFLICT", "The requested position is already in use.");
        if (error.code === "P2003" || error.code === "P2025") {
          throw new AuthHttpError(404, "NOT_FOUND", "The requested resource or its parent was not found.");
        }
      }
      throw error;
    });
    registerAdminArticleRoutes(scope, database);
    scope.register(async (assets) => registerAdminAssets(assets, database, config));
    registerAdminSiteRoutes(scope, config, database);
    registerAdminTrafficRoutes(scope, database);
    registerAdminFriendRoutes(scope, database);
    registerAdminProjectRoutes(scope, database);
    registerAdminSubscriptionRoutes(scope, config, database);
  }, { prefix: "/api/v1/admin" });
  return app;
}
