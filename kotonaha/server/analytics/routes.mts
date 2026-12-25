import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { adminSecurity, articleParams, id, publicErrors } from "../articles/contract.mjs";
import { articleNotFound, publicArticle } from "../articles/service.mjs";
import { AuthHttpError, errorResponse, trustedOriginHeaders } from "../auth/contract.mjs";
import type { ServerConfig } from "../config.mjs";
import type { Database } from "../database.mjs";
import { readOnlineTrend, readSiteTraffic, recordHeartbeat, sampleSeconds } from "./traffic.mjs";

const counter = Type.String({ pattern: "^(0|[1-9][0-9]*)$" });
const tags = ["Traffic analytics"];
const trendRange = Type.Union([Type.Literal("15m"), Type.Literal("1h"), Type.Literal("24h")], { default: "15m" });
const online = Type.Integer({ minimum: 0 });

export function registerAdminTrafficRoutes(app: FastifyInstance, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  server.get("/analytics/online-trend", {
    schema: {
      tags, security: adminSecurity, summary: "Get recent online browser counts in chronological order",
      querystring: Type.Object({
        range: Type.Optional(trendRange),
      }, { additionalProperties: false }),
      response: {
        200: Type.Object({
          range: trendRange, intervalSeconds: Type.Literal(sampleSeconds),
          samples: Type.Array(Type.Object({
            time: Type.Integer({ description: "Start of the sampling slot, in Unix milliseconds." }), online,
          })),
        }),
        400: errorResponse, 401: errorResponse, 500: errorResponse,
      },
    },
  }, async ({ query }) => readOnlineTrend(database, query.range ?? "15m"));
}

export function registerTrafficRoutes(app: FastifyInstance, config: ServerConfig, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  server.addHook("onRequest", async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
  });
  server.get("/home/stats", {
    schema: {
      tags, summary: "Get online readers, cumulative visits and distinct browsers",
      response: {
        200: Type.Object({ onlineReaders: online, totalVisits: counter, totalVisitors: counter }),
        500: errorResponse,
      },
    },
  }, async () => readSiteTraffic(database));

  server.get("/articles/:id/views", {
    schema: {
      tags, summary: "Get the shared reading count for a published article",
      params: articleParams,
      response: { 200: Type.Object({ articleId: id, viewCount: counter }), ...publicErrors },
    },
  }, async ({ params }) => {
    const article = await database.article.findFirst({
      where: { id: params.id, ...publicArticle }, select: { id: true, viewCount: true },
    });
    if (!article) throw articleNotFound();
    return { articleId: article.id, viewCount: article.viewCount.toString() };
  });

  server.post("/analytics/heartbeat", {
    config: { rateLimit: { max: 120, timeWindow: "1 minute" } },
    onRequest: async (request) => {
      if (!config.trustedOrigins.has(request.headers.origin ?? "")) {
        throw new AuthHttpError(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed.");
      }
    },
    schema: {
      tags, summary: "Record anonymous presence and count a new visit or article read",
      headers: trustedOriginHeaders,
      body: Type.Object({ visitorId: id, articleId: Type.Optional(id) }, { additionalProperties: false }),
      response: {
        204: Type.Null({ description: "Heartbeat recorded. No response body." }), ...publicErrors, 403: errorResponse,
        413: errorResponse, 415: errorResponse, 429: errorResponse,
      },
    },
  }, async ({ body }, reply) => {
    await recordHeartbeat(database, body.visitorId, body.articleId);
    return reply.code(204).send(null);
  });
}
