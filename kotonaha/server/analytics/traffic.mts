import { setTimeout as delay } from "node:timers/promises";
import { Prisma } from "../../build/generated/prisma/client.mjs";
import { articleNotFound, publicArticle } from "../articles/service.mjs";
import type { Database } from "../database.mjs";

const onlineWindowSeconds = 90;
const sessionTimeoutSeconds = 30 * 60;
const presenceRetentionSeconds = 24 * 60 * 60;
const cleanupIntervalMs = 60 * 60_000;
const heartbeatAttempts = 3;
export const sampleSeconds = 30;
const trendMinutes = { "15m": 15, "1h": 60, "24h": 1440 } as const;

const onlineCount = Prisma.sql`(
  SELECT count(*)::int FROM "SiteVisitorPresence"
  WHERE "lastSeenAt" > now() - make_interval(secs => ${onlineWindowSeconds}::int)
)`;
const currentSlot = Prisma.sql`date_bin(make_interval(secs => ${sampleSeconds}::int), now(), timestamptz 'epoch')`;

export async function readSiteTraffic(database: Database) {
  const [stats] = await database.$queryRaw<{ onlineReaders: number; totalVisits: string; totalVisitors: string }[]>`
    SELECT ${onlineCount} AS "onlineReaders", "totalVisits"::text, "totalVisitors"::text
    FROM "SiteTraffic" WHERE "id" = 1
  `;
  return stats;
}

export async function sampleOnlineReaders(database: Database) {
  // Use an interactive transaction so the adapter applies ReadCommitted even for one statement.
  await database.$transaction(async (transaction) => {
    await transaction.$executeRaw`
      INSERT INTO "OnlineSample" ("time", "online") VALUES (${currentSlot}, ${onlineCount})
      ON CONFLICT ("time") DO NOTHING
    `;
  }, { isolationLevel: "ReadCommitted" });
}

export async function readOnlineTrend(database: Database, range: keyof typeof trendMinutes) {
  // Replace the current slot with a live count without writing on dashboard reads.
  const rows = await database.$queryRaw<{ time: Date; online: number }[]>`
    SELECT "time", "online" FROM "OnlineSample"
    WHERE "time" >= ${currentSlot} - make_interval(mins => ${trendMinutes[range]}::int)
      AND "time" < ${currentSlot}
    UNION ALL
    SELECT ${currentSlot}, ${onlineCount}
    ORDER BY "time"
  `;
  const samples = rows.map(({ time, online }) => ({ time: time.getTime(), online }));
  return { range, intervalSeconds: sampleSeconds, samples } as const;
}

export function startOnlineSampling(database: Database, onError: () => void) {
  let active: Promise<void> | undefined;
  function sample() {
    if (active) return;
    active = sampleOnlineReaders(database).catch(onError).finally(() => { active = undefined; });
  }
  sample();
  const timer = setInterval(sample, sampleSeconds * 1000);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await active;
  };
}

export async function recordHeartbeat(database: Database, visitorId: string, articleId?: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      await writeHeartbeat(database, visitorId, articleId);
      return;
    } catch (error) {
      if (attempt === heartbeatAttempts || !isHeartbeatConflict(error)) throw error;
      await delay(attempt * 15);
    }
  }
}

function isHeartbeatConflict(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2034") return true;
  if (error.code !== "P2010") return false;
  const adapterError = error.meta?.driverAdapterError as { cause?: { originalCode?: string } } | undefined;
  const sqlState = adapterError?.cause?.originalCode ?? error.meta?.code;
  return sqlState === "40001" || sqlState === "40P01";
}

async function writeHeartbeat(database: Database, visitorId: string, articleId?: string) {
  await database.$transaction(async (transaction) => {
    if (articleId) {
      const article = await transaction.article.findFirst({
        where: { id: articleId, ...publicArticle }, select: { id: true },
      });
      if (!article) throw articleNotFound();
    }

    // Only a new presence row or a row that has been idle long enough counts a new visit.
    const visits = await transaction.$executeRaw`
      INSERT INTO "SiteVisitorPresence" ("visitorId", "lastSeenAt")
      VALUES (${visitorId}::uuid, now())
      ON CONFLICT ("visitorId") DO UPDATE SET "lastSeenAt" = EXCLUDED."lastSeenAt"
      WHERE "SiteVisitorPresence"."lastSeenAt" <= now() - make_interval(secs => ${sessionTimeoutSeconds}::int)
    `;
    if (visits) {
      const firstVisit = await transaction.siteVisitor.createMany({ data: [{ visitorId }], skipDuplicates: true });
      await transaction.siteTraffic.update({
        where: { id: 1 },
        data: { totalVisits: { increment: 1 }, totalVisitors: { increment: firstVisit.count } },
      });
    } else {
      await transaction.$executeRaw`
        UPDATE "SiteVisitorPresence" SET "lastSeenAt" = now()
        WHERE "visitorId" = ${visitorId}::uuid AND "lastSeenAt" < now()
      `;
    }

    if (!articleId) return;
    const reads = await transaction.$executeRaw`
      INSERT INTO "ArticleReaderPresence" ("articleId", "visitorId", "lastSeenAt")
      VALUES (${articleId}::uuid, ${visitorId}::uuid, now())
      ON CONFLICT ("articleId", "visitorId") DO UPDATE SET "lastSeenAt" = EXCLUDED."lastSeenAt"
      WHERE "ArticleReaderPresence"."lastSeenAt" <= now() - make_interval(secs => ${sessionTimeoutSeconds}::int)
    `;
    if (reads) {
      await transaction.article.update({ where: { id: articleId }, data: { viewCount: { increment: 1 } } });
    } else {
      await transaction.$executeRaw`
        UPDATE "ArticleReaderPresence" SET "lastSeenAt" = now()
        WHERE "articleId" = ${articleId}::uuid AND "visitorId" = ${visitorId}::uuid AND "lastSeenAt" < now()
      `;
    }
  }, { isolationLevel: "ReadCommitted" });
}

export function startPresenceCleanup(database: Database, onError: () => void) {
  let active: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (active) return;
    active = database.$transaction([
      database.$executeRaw`DELETE FROM "OnlineSample" WHERE "time" < ${currentSlot} - interval '24 hours'`,
      database.$executeRaw`DELETE FROM "SiteVisitorPresence"
        WHERE "lastSeenAt" < now() - make_interval(secs => ${presenceRetentionSeconds}::int)`,
      database.$executeRaw`DELETE FROM "ArticleReaderPresence"
        WHERE "lastSeenAt" < now() - make_interval(secs => ${presenceRetentionSeconds}::int)`,
    ]).then(() => undefined).catch(onError).finally(() => { active = undefined; });
  }, cleanupIntervalMs);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await active;
  };
}
