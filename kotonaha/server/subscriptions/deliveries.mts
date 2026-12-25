import type { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { Prisma } from "../../build/generated/prisma/client.mjs";
import { adminErrors, adminSecurity, category, id, language, pageQuery } from "../articles/contract.mjs";
import { pagination } from "../articles/service.mjs";
import { AuthHttpError, errorResponse } from "../auth/contract.mjs";
import type { Database } from "../database.mjs";
import { maxAttempts } from "./worker.mjs";

const status = Type.Union([Type.Literal("pending"), Type.Literal("sent"), Type.Literal("failed")]);
const nullableDate = Type.Union([Type.String({ format: "date-time" }), Type.Null()]);
const nullableText = Type.Union([Type.String(), Type.Null()]);
const key = Type.Object({ articleId: id, subscriberId: id }, { additionalProperties: false });
const querySchema = Type.Object({
  ...pageQuery.properties, status: Type.Optional(status), category: Type.Optional(category),
  email: Type.Optional(Type.String({ maxLength: 254, pattern: "^[^\\x00]*$" })),
}, { additionalProperties: false });
const delivery = Type.Object({
  ...key.properties, email: Type.String(), category, language, title: nullableText,
  status, attempts: Type.Integer(), nextAttemptAt: nullableDate, sentAt: nullableDate, lastError: nullableText,
});
const pageSchema = Type.Object({
  items: Type.Array(delivery), page: Type.Integer(), limit: Type.Integer(), total: Type.Integer(),
  counts: Type.Object({ pending: Type.Integer(), sent: Type.Integer(), failed: Type.Integer() }),
});

// The worker increments attempts before SMTP returns. The final claim is still pending
// until the worker reports failure or its five-minute lease runs out.
function filters(now: Date) {
  return {
    sent: { sentAt: { not: null } },
    pending: { sentAt: null, OR: [{ attempts: { lt: maxAttempts } }, { nextAttemptAt: { gt: now } }] },
    failed: { sentAt: null, attempts: { gte: maxAttempts }, nextAttemptAt: { lte: now } },
  } satisfies Record<string, Prisma.ArticleDeliveryWhereInput>;
}

export function registerDeliveryRoutes(app: FastifyInstance, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const admin = { tags: ["Subscriptions"], security: adminSecurity };
  server.get("/subscriptions/deliveries", {
    schema: {
      ...admin, summary: "List article deliveries and status counts", querystring: querySchema,
      response: { 200: pageSchema, 400: errorResponse, 401: errorResponse, 500: errorResponse },
    },
  }, async ({ query }) => {
    const { page, limit, take, skip } = pagination(query);
    const term = query.email?.trim().toLowerCase().replace(/[\\%_]/g, "\\$&");
    const base = { category: query.category, email: term ? { contains: term } : undefined };
    const now = new Date();
    const states = filters(now);
    const [rows, pending, sent, failed] = await database.$transaction([
      database.articleDelivery.findMany({
        where: { ...base, ...(query.status && states[query.status]) }, take, skip,
        orderBy: [{ createdAt: "desc" }, { articleId: "desc" }, { subscriberId: "desc" }],
        include: { article: { select: { translations: { select: { language: true, title: true } } } } },
      }),
      database.articleDelivery.count({ where: { ...base, ...states.pending } }),
      database.articleDelivery.count({ where: { ...base, ...states.sent } }),
      database.articleDelivery.count({ where: { ...base, ...states.failed } }),
    ], { isolationLevel: "RepeatableRead" });
    const counts = { pending, sent, failed };
    const items = rows.map(row => {
      const exhausted = row.attempts >= maxAttempts && row.nextAttemptAt <= now;
      const status: keyof typeof counts = row.sentAt ? "sent" : exhausted ? "failed" : "pending";
      return {
        articleId: row.articleId, subscriberId: row.subscriberId, email: row.email, category: row.category,
        title: row.article.translations.find(t => t.language === row.language)?.title ?? null,
        language: row.language, status, attempts: row.attempts, lastError: row.lastError,
        nextAttemptAt: status === "pending" ? row.nextAttemptAt.toISOString() : null,
        sentAt: row.sentAt?.toISOString() ?? null,
      };
    });
    return { items, page, limit, counts, total: query.status ? counts[query.status] : pending + sent + failed };
  });

  server.post("/subscriptions/deliveries/retry", {
    config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
    schema: {
      ...admin, summary: "Requeue one exhausted article delivery", body: key,
      response: { 200: Type.Object({ success: Type.Literal(true) }), ...adminErrors, 429: errorResponse },
    },
  }, async ({ body }) => {
    const now = new Date();
    const result = await database.articleDelivery.updateMany({
      where: { ...body, ...filters(now).failed },
      data: { attempts: 0, nextAttemptAt: now, lastError: null },
    });
    if (!result.count) {
      const exists = await database.articleDelivery.findUnique({
        where: { articleId_subscriberId: body }, select: { articleId: true },
      });
      if (!exists) throw new AuthHttpError(404, "NOT_FOUND", "Delivery not found.");
      throw new AuthHttpError(409, "CONFLICT", "Only failed deliveries can be retried.");
    }
    return { success: true as const };
  });
}
