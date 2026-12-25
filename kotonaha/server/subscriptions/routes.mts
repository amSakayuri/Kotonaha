import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { Prisma, type EmailSubscription } from "../../build/generated/prisma/client.mjs";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { SubscriptionCategory } from "../../build/generated/prisma/enums.mjs";
import { adminErrors, adminSecurity, articleType, category, id, languageQuery, pageQuery, publicErrors } from "../articles/contract.mjs";
import { articleCategories, pagination } from "../articles/service.mjs";
import { AuthHttpError, errorResponse } from "../auth/contract.mjs";
import type { ServerConfig } from "../config.mjs";
import type { Database } from "../database.mjs";
import { rssLink, subscriptionLinkId, subscriptionLink, tokenPattern } from "./links.mjs";
import { encryptSmtpPassword, smtpTransport } from "./mail.mjs";
import { registerDeliveryRoutes } from "./deliveries.mjs";
import { readBlogName } from "../landing/settings.mjs";

const tags = ["Subscriptions"];
const rssUrl = Type.String({ format: "uri", description: "Absolute RSS feed URL for the requested language." });
const subscriptionOptions = Type.Object({
  allRssUrl: rssUrl,
  categories: Type.Array(Type.Object({ category, articleTypes: Type.Array(articleType), rssUrl })),
  emailEnabled: Type.Boolean({ description: "Whether SMTP is configured. Delivery can still fail." }),
});
const email = Type.String({ format: "email", minLength: 3, maxLength: 254 });
const subscriptionStatus = Type.Union([Type.Literal("pending"), Type.Literal("confirmed")]);
const subscriptionQuery = Type.Object({
  ...pageQuery.properties,
  email: Type.Optional(email),
  category: Type.Optional(category),
  status: Type.Optional(subscriptionStatus),
}, { additionalProperties: false });
const subscriptionBody = Type.Object({ email, category, status: subscriptionStatus }, { additionalProperties: false });
const subscriptionParams = Type.Object({ id });
const subscriptionRecord = Type.Object({
  id, ...subscriptionBody.properties,
  confirmedAt: Type.Union([Type.String({ format: "date-time" }), Type.Null()]),
});
const subscriptionPage = Type.Object({
  items: Type.Array(subscriptionRecord),
  page: Type.Integer(), limit: Type.Integer(),
  total: Type.Integer({ description: "Matching email/category pairs, including unconfirmed requests unless filtered." }),
});
const success = Type.Object({ success: Type.Literal(true) });
const tokenQuery = Type.Object({ token: Type.String({ pattern: tokenPattern }) }, { additionalProperties: false });
const mailProperties = {
  host: Type.String({ minLength: 1, maxLength: 253, pattern: "^[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?$" }),
  port: Type.Integer({ minimum: 1, maximum: 65535 }),
  secure: Type.Boolean(),
  username: Type.String({ minLength: 1, maxLength: 254 }),
  fromAddress: email,
};
const smtpStatus = Type.Union([
  Type.Object({ configured: Type.Literal(false) }),
  Type.Object({ configured: Type.Literal(true), ...mailProperties }),
]);

function mailUnavailable() {
  return new AuthHttpError(503, "MAIL_UNAVAILABLE", "Subscription email is currently unavailable.");
}

function invalidSubscriptionToken() {
  return new AuthHttpError(400, "INVALID_SUBSCRIPTION_TOKEN", "The subscription link is invalid or expired.");
}

async function requireCurrentSubscription(database: Database, linkId: string) {
  const subscription = await database.emailSubscription.findUnique({ where: { linkId }, select: { id: true } });
  if (!subscription) throw invalidSubscriptionToken();
}

export function registerSubscriptionRoutes(app: FastifyInstance, config: ServerConfig, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  server.addHook("onRequest", async (_request, reply) => {
    reply.header("Cache-Control", "no-store").header("Referrer-Policy", "no-referrer");
  });
  server.get("/", {
    prefixTrailingSlash: "no-slash",
    schema: {
      tags, summary: "Get RSS feeds and email subscription availability",
      querystring: languageQuery,
      response: { 200: subscriptionOptions, 400: errorResponse, 500: errorResponse },
    },
  }, async ({ query }) => {
    const language = query.lang ?? "zh";
    const smtp = await database.smtpSettings.findUnique({ where: { id: 1 }, select: { id: true } });
    return {
      allRssUrl: rssLink(config, language),
      categories: Object.values(SubscriptionCategory).map((category) => ({
        category, articleTypes: articleCategories[category], rssUrl: rssLink(config, language, category),
      })),
      emailEnabled: smtp !== null,
    };
  });

  server.post("/", {
    prefixTrailingSlash: "no-slash",
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    schema: {
      tags, summary: "Request an email subscription confirmation for one category",
      body: Type.Object({ email, category }, { additionalProperties: false }),
      response: { 202: success, ...publicErrors, 413: errorResponse, 415: errorResponse, 429: errorResponse, 503: errorResponse },
    },
  }, async ({ body }, reply) => {
    const settings = await database.smtpSettings.findUnique({ where: { id: 1 } });
    if (!settings) throw mailUnavailable();
    const key = { email: body.email.toLowerCase(), category: body.category };
    await database.emailSubscription.createMany({ data: [key], skipDuplicates: true });
    const subscriber = await database.emailSubscription.findUnique({ where: { email_category: key }, select: { linkId: true } });
    if (!subscriber) return reply.code(202).send({ success: true as const });
    const now = new Date();
    const cutoff = new Date(now.getTime() - 5 * 60 * 1000);
    const claim = await database.emailSubscription.updateMany({
      where: { linkId: subscriber.linkId, confirmedAt: null, OR: [{ confirmationSentAt: null }, { confirmationSentAt: { lt: cutoff } }] },
      data: { confirmationSentAt: now },
    });
    if (claim.count) {
      try {
        await smtpTransport(settings, config.mailSecret).sendMail({
          from: settings.fromAddress,
          to: key.email,
          subject: `Confirm your ${key.category} subscription · ${await readBlogName(database, config)}`,
          text: `Confirm your subscription within 24 hours:\n${subscriptionLink(config, subscriber.linkId, "confirm")}\n\nIf you did not request this, ignore this email.`,
        });
      } catch {
        await database.emailSubscription.updateMany({
          where: { linkId: subscriber.linkId, confirmationSentAt: now }, data: { confirmationSentAt: null },
        });
        throw mailUnavailable();
      }
    }
    return reply.code(202).send({ success: true as const });
  });

  for (const action of ["confirm", "unsubscribe"] as const) {
    server.get(`/${action}`, {
      schema: {
        tags, summary: action === "confirm" ? "Show the email confirmation form" : "Show the unsubscribe form",
        querystring: tokenQuery,
        response: { 200: { content: { "text/html": { schema: Type.String() } } }, ...publicErrors },
      },
    }, async ({ query }, reply) => {
      const linkId = subscriptionLinkId(query.token, action, config.mailSecret);
      if (!linkId) throw invalidSubscriptionToken();
      if (action === "confirm") await requireCurrentSubscription(database, linkId);
      const label = action === "confirm" ? "Confirm subscription" : "Unsubscribe";
      return reply.type("text/html; charset=utf-8").send(
        `<!doctype html><html lang="en"><meta charset="utf-8"><title>${label}</title><form method="post" enctype="text/plain"><button>${label}</button></form></html>`,
      );
    });
    server.post(`/${action}`, {
      schema: {
        tags, summary: action === "confirm" ? "Confirm an email subscription" : "Unsubscribe from one category",
        querystring: tokenQuery, response: { 200: success, ...publicErrors },
      },
    }, async ({ query }) => {
      const linkId = subscriptionLinkId(query.token, action, config.mailSecret);
      if (!linkId) throw invalidSubscriptionToken();
      if (action === "confirm") {
        const confirmed = await database.emailSubscription.updateMany({
          where: { linkId, confirmedAt: null }, data: { confirmedAt: new Date() },
        });
        if (confirmed.count === 0) await requireCurrentSubscription(database, linkId);
      } else {
        await database.emailSubscription.deleteMany({ where: { linkId } });
      }
      return { success: true as const };
    });
  }
}

type SubscriptionRow = Pick<EmailSubscription, "id" | "email" | "category" | "confirmedAt">;

function subscriptionDto({ id, email, category, confirmedAt }: SubscriptionRow) {
  return {
    id, email, category, status: confirmedAt ? "confirmed" as const : "pending" as const,
    confirmedAt: confirmedAt?.toISOString() ?? null,
  };
}

function handleSubscriptionConflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new AuthHttpError(409, "CONFLICT", "This email already has a subscription in this category.");
  }
  throw error;
}

export function registerAdminSubscriptionRoutes(app: FastifyInstance, config: ServerConfig, database: Database) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const admin = { tags, security: adminSecurity };
  registerDeliveryRoutes(app, database);
  server.get("/subscriptions", {
    schema: {
      ...admin, summary: "List email subscriptions by address, category and confirmation status",
      querystring: subscriptionQuery,
      response: { 200: subscriptionPage, 400: errorResponse, 401: errorResponse, 500: errorResponse },
    },
  }, async ({ query }) => {
    const { page, limit, take, skip } = pagination(query);
    const where = {
      email: query.email?.toLowerCase(),
      category: query.category,
      confirmedAt: query.status === "confirmed" ? { not: null } : query.status === "pending" ? null : undefined,
    };
    const [rows, total] = await database.$transaction([
      database.emailSubscription.findMany({
        where, take, skip, orderBy: [{ email: "asc" }, { category: "asc" }],
        select: { id: true, email: true, category: true, confirmedAt: true },
      }),
      database.emailSubscription.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    const items = rows.map(subscriptionDto);
    return { items, page, limit, total };
  });

  server.post("/subscriptions", {
    schema: {
      ...admin, summary: "Create a subscription without sending email", body: subscriptionBody,
      response: { 201: subscriptionRecord, ...adminErrors },
    },
  }, async ({ body }, reply) => {
    const row = await database.emailSubscription.create({
      data: {
        email: body.email.toLowerCase(), category: body.category,
        confirmedAt: body.status === "confirmed" ? new Date() : null,
      },
    }).catch(handleSubscriptionConflict);
    return reply.code(201).send(subscriptionDto(row));
  });

  server.put("/subscriptions/:id", {
    schema: {
      ...admin, summary: "Update a subscription without sending email", params: subscriptionParams,
      body: subscriptionBody, response: { 200: subscriptionRecord, ...adminErrors },
    },
  }, async ({ params, body }) => {
    const email = body.email.toLowerCase();
    const row = await database.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<SubscriptionRow[]>`
        SELECT "id", "email", "category", "confirmedAt" FROM "EmailSubscription"
        WHERE "id" = ${params.id}::uuid FOR UPDATE
      `;
      if (!current) throw new AuthHttpError(404, "NOT_FOUND", "Subscription not found.");
      const changed = current.email !== email || current.category !== body.category;
      const reset = changed || (body.status === "pending" && current.confirmedAt !== null);
      if (reset) {
        await tx.articleDelivery.deleteMany({ where: { subscriberId: current.id, sentAt: null } });
      }
      const previousConfirmation = changed ? null : current.confirmedAt;
      const confirmedAt = body.status === "confirmed" ? previousConfirmation ?? new Date() : null;
      return tx.emailSubscription.update({
        where: { id: current.id },
        data: {
          email, category: body.category, confirmedAt,
          ...(reset && { linkId: randomUUID(), confirmationSentAt: null }),
        },
      });
    }, { isolationLevel: "ReadCommitted" }).catch(handleSubscriptionConflict);
    return subscriptionDto(row);
  });

  server.delete("/subscriptions/:id", {
    schema: {
      ...admin, summary: "Delete an email subscription and its deliveries", params: subscriptionParams,
      response: { 200: success, ...adminErrors },
    },
  }, async ({ params }) => {
    await database.emailSubscription.delete({ where: { id: params.id }, select: { id: true } });
    return { success: true as const };
  });

  const select = { host: true, port: true, secure: true, username: true, fromAddress: true } as const;
  server.get("/subscriptions/smtp", {
    schema: { ...admin, response: { 200: smtpStatus, ...adminErrors } },
  }, async () => {
    const settings = await database.smtpSettings.findUnique({ where: { id: 1 }, select });
    return settings ? { configured: true as const, ...settings } : { configured: false as const };
  });
  server.put("/subscriptions/smtp", {
    schema: {
      ...admin,
      body: Type.Object({
        ...mailProperties, password: Type.String({ minLength: 1, maxLength: 1024 }),
      }, { additionalProperties: false }),
      response: { 200: smtpStatus, ...adminErrors },
    },
  }, async ({ body }) => {
    const { password, ...settings } = body;
    const data = { ...settings, encryptedPassword: encryptSmtpPassword(password, config.mailSecret) };
    const stored = await database.smtpSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data, select });
    return { configured: true as const, ...stored };
  });
  server.post("/subscriptions/smtp/send-test", {
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    schema: {
      ...admin, summary: "Send one test email using the saved SMTP settings",
      body: Type.Object({ email }, { additionalProperties: false }),
      response: { 200: success, ...adminErrors, 429: errorResponse, 502: errorResponse, 503: errorResponse },
    },
  }, async ({ body }) => {
    const settings = await database.smtpSettings.findUnique({ where: { id: 1 } });
    if (!settings) throw mailUnavailable();
    const name = await readBlogName(database, config);
    try {
      await smtpTransport(settings, config.mailSecret).sendMail({
        from: settings.fromAddress, to: { name: "", address: body.email },
        subject: name + " ? SMTP test",
        text: "This is a test email from " + name + ". No subscription was created.",
      });
    } catch {
      throw new AuthHttpError(502, "SMTP_SEND_FAILED", "Could not send the test email.");
    }
    return { success: true as const };
  });
  server.post("/subscriptions/smtp/test", {
    schema: { ...admin, response: { 200: success, ...adminErrors, 502: errorResponse, 503: errorResponse } },
  }, async () => {
    const settings = await database.smtpSettings.findUnique({ where: { id: 1 } });
    if (!settings) throw mailUnavailable();
    try {
      await smtpTransport(settings, config.mailSecret).verify();
    } catch {
      throw new AuthHttpError(502, "SMTP_CONNECTION_FAILED", "Could not connect or authenticate to the SMTP server.");
    }
    return { success: true as const };
  });
}
