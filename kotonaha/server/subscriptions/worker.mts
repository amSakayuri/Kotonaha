import type { FastifyBaseLogger } from "fastify";
import type { ServerConfig } from "../config.mjs";
import type { Database } from "../database.mjs";
import { articleLink, subscriptionLink } from "./links.mjs";
import { smtpTransport } from "./mail.mjs";
import { readBlogName } from "../landing/settings.mjs";

export const maxAttempts = 8;

// Only persist known failure categories. SMTP diagnostics can contain credentials and addresses.
function deliveryError(error: unknown) {
  const code = error instanceof Error && "code" in error ? error.code : null;
  switch (code) {
    case "EAUTH": return "SMTP authentication failed.";
    case "ETIMEDOUT": return "SMTP connection timed out.";
    case "ECONNECTION": case "ESOCKET": return "SMTP connection failed.";
    case "EENVELOPE": return "SMTP envelope rejected.";
    default: return "Email delivery failed.";
  }
}
const batchSize = 8;
const pollIntervalMs = 5000;

export async function deliverArticleEmails(database: Database, config: ServerConfig, log: FastifyBaseLogger) {
  const settings = await database.smtpSettings.findUnique({ where: { id: 1 } });
  if (!settings) return;
  const transport = smtpTransport(settings, config.mailSecret);
  const claims = await database.$queryRaw<{ articleId: string; subscriberId: string; attempts: number }[]>`
    WITH ready AS (
      SELECT "articleId", "subscriberId"
      FROM "ArticleDelivery"
      WHERE "sentAt" IS NULL AND "nextAttemptAt" <= now() AND "attempts" < ${maxAttempts}
      ORDER BY "nextAttemptAt", "articleId", "subscriberId"
      LIMIT ${batchSize} FOR UPDATE SKIP LOCKED
    )
    UPDATE "ArticleDelivery" AS delivery
    SET "attempts" = delivery."attempts" + 1, "nextAttemptAt" = now() + interval '5 minutes'
    FROM ready
    WHERE delivery."articleId" = ready."articleId" AND delivery."subscriberId" = ready."subscriberId"
    RETURNING delivery."articleId", delivery."subscriberId", delivery."attempts"
  `;
  if (!claims.length) return;
  const blogName = await readBlogName(database, config);
  const results = await Promise.allSettled(claims.map(async ({ articleId, subscriberId, attempts }) => {
    const key = { articleId, subscriberId };
    const delivery = await database.articleDelivery.findUnique({
      where: { articleId_subscriberId: key },
      include: { subscriber: true },
    });
    if (!delivery?.subscriber.confirmedAt || delivery.attempts !== attempts || delivery.sentAt ||
        delivery.email !== delivery.subscriber.email || delivery.category !== delivery.subscriber.category) return;
    const translation = await database.articleTranslation.findUnique({
      where: { articleId_language: { articleId, language: delivery.language }, publishedAt: { not: null } },
    });
    if (!translation) return;
    const title = translation.title ?? (translation.language === "zh" ? "即时" : "Short");
    const url = articleLink(config, delivery.subscriber.category, articleId, delivery.language);
    const unsubscribe = subscriptionLink(config, delivery.subscriber.linkId, "unsubscribe");
    try {
      await transport.sendMail({
        from: settings.fromAddress,
        to: delivery.subscriber.email,
        subject: `${title} · ${blogName}`,
        text: `${title}\n\n${url}\n\n${translation.markdown.slice(0, 500)}\n\nUnsubscribe: ${unsubscribe}`,
        list: { unsubscribe },
        messageId: `<${articleId}.${subscriberId}@${new URL(config.siteOrigin).hostname}>`,
      });
    } catch (error) {
      const retryDelayMs = attempts >= maxAttempts ? 0 : Math.min(60, 2 ** attempts) * 60_000;
      await database.articleDelivery.updateMany({
        where: { ...key, attempts, sentAt: null }, data: { lastError: deliveryError(error), nextAttemptAt: new Date(Date.now() + retryDelayMs) },
      });
      log.warn({ attempts }, "Article email delivery failed");
      return;
    }
    await database.articleDelivery.updateMany({ where: { ...key, attempts }, data: { sentAt: new Date(), lastError: null } });
  }));
  if (results.some((result) => result.status === "rejected")) log.error("Article delivery could not be recorded");
}

export function startArticleEmailWorker(database: Database, config: ServerConfig, log: FastifyBaseLogger) {
  let active: Promise<void> | undefined;
  function poll() {
    if (active) return;
    active = deliverArticleEmails(database, config, log)
      .catch(() => { log.error("Article email worker failed"); })
      .finally(() => { active = undefined; });
  }
  const timer = setInterval(poll, pollIntervalMs);
  timer.unref();
  poll();
  return async () => {
    clearInterval(timer);
    await active;
  };
}
