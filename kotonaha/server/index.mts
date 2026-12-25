import "dotenv/config";
import { buildServer } from "./app.mjs";
import { readServerConfig } from "./config.mjs";
import { createDatabase } from "./database.mjs";
import { startArticleEmailWorker } from "./subscriptions/worker.mjs";
import { startOnlineSampling, startPresenceCleanup } from "./analytics/traffic.mjs";
import { startSearchIndexer } from "./search/indexer.mjs";
import { MeilisearchClient } from "./search/meilisearch.mjs";

import { startScheduler } from "./articles/scheduler.mjs";

const config = readServerConfig();
const database = createDatabase(config.databaseUrl);
const app = await buildServer(config, database);
let stopScheduler: (() => Promise<void>) | undefined;
let stopEmailWorker: (() => Promise<void>) | undefined;
let stopPresenceCleanup: (() => Promise<void>) | undefined;
let stopOnlineSampling: (() => Promise<void>) | undefined;
let stopSearchIndexer: (() => Promise<void>) | undefined;
app.addHook("preClose", async () => {
  await Promise.all([stopScheduler?.(), stopEmailWorker?.(), stopPresenceCleanup?.(), stopOnlineSampling?.(), stopSearchIndexer?.()]);
});
try {
  const address = await app.listen({ port: config.port, host: config.host });
  stopScheduler = startScheduler(database, app.log);
  stopEmailWorker = startArticleEmailWorker(database, config, app.log);
  stopPresenceCleanup = startPresenceCleanup(database, () => app.log.error("Reader presence cleanup failed"));
  stopOnlineSampling = startOnlineSampling(database, () => app.log.error("Online reader sampling failed"));
  if (config.search) {
    stopSearchIndexer = startSearchIndexer(database, new MeilisearchClient(config.search), () => {
      app.log.error("Article search indexing failed");
    });
  }
  console.info(`Kotonaha API listening at ${address}`);
} catch {
  console.error("Unable to start the administrator API.");
  await app.close();
  process.exitCode = 1;
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void app.close().catch(() => {
      process.exitCode = 1;
    });
  });
}
