import type { FastifyBaseLogger } from "fastify";
import type { Database } from "../database.mjs";
import { publishTranslation } from "./service.mjs";

export async function publishDue(database: Database, log: FastifyBaseLogger) {
  const due = await database.articleTranslation.findMany({
    where: { scheduledAt: { lte: new Date() }, publishedAt: null, article: { deletedAt: null } },
    select: { articleId: true, language: true, scheduledAt: true },
    orderBy: [{ scheduledAt: "asc" }, { articleId: "asc" }, { language: "asc" }], take: 50,
  });
  for (const { articleId, language, scheduledAt } of due) {
    if (!scheduledAt) continue;
    try {
      await publishTranslation(database, articleId, language, scheduledAt);
    } catch {
      log.warn({ articleId, language }, "Scheduled publication failed, will retry if still pending");
    }
  }
}

export function startScheduler(database: Database, log: FastifyBaseLogger) {
  let running: Promise<void> | undefined;
  function poll() {
    running ??= publishDue(database, log)
      .catch(() => { log.error("Could not load scheduled articles"); })
      .finally(() => { running = undefined; });
  }
  const timer = setInterval(poll, 5000);
  timer.unref();
  poll();
  return async () => {
    clearInterval(timer);
    await running;
  };
}
