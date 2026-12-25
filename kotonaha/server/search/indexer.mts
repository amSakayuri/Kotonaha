import type { Database } from "../database.mjs";
import { publicArticle, publishedTranslations } from "../articles/service.mjs";
import { markdownText } from "../landing/markdown.mjs";
import type { MeilisearchClient } from "./meilisearch.mjs";

const pollIntervalMs = 2_000;
const batchSize = 16;

export function createSearchIndexer(database: Database, search: MeilisearchClient) {
  let initialized = false;
  return async function synchronizeSearchIndex() {
    const synchronized = await database.$transaction(async (transaction) => {
      const [{ locked }] = await transaction.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(hashtext('kotonaha.article_search')::bigint) AS locked
      `;
      if (!locked) return false;
      if (!initialized) {
        await search.ensureIndex();
        await transaction.$executeRaw`
          INSERT INTO "ArticleSearchJob" ("articleId")
          SELECT "id" FROM "Article" WHERE "firstPublishedAt" IS NOT NULL
          ON CONFLICT DO NOTHING
        `;
        return true;
      }
      const jobs = await transaction.articleSearchJob.findMany({
        take: batchSize, orderBy: [{ queuedAt: "asc" }, { articleId: "asc" }],
        select: { articleId: true, revision: true },
      });
      if (!jobs.length) return true;

      const articles = await transaction.article.findMany({
        where: { ...publicArticle, id: { in: jobs.map(({ articleId }) => articleId) } },
        select: { id: true, tags: true, translations: { where: publishedTranslations } },
      });
      const present = new Set(articles.map(({ id }) => id));
      const documents = articles.map(({ id, tags, translations }) => {
        const zh = translations.find(({ language }) => language === "zh");
        const en = translations.find(({ language }) => language === "en");
        return {
          id, tags, titleZh: zh?.title ?? "", titleEn: en?.title ?? "",
          bodyZh: zh ? markdownText(zh.markdown) : "", bodyEn: en ? markdownText(en.markdown) : "",
        };
      });
      const retired = jobs.filter(({ articleId }) => !present.has(articleId)).map(({ articleId }) => articleId);
      if (documents.length) await search.replaceDocuments(documents);
      if (retired.length) await search.deleteDocuments(retired);
      // Remove only the revisions just sent. Writes that arrived during indexing stay queued.
      await transaction.articleSearchJob.deleteMany({ where: { OR: jobs } });
      return true;
    }, { timeout: 90_000 });
    if (synchronized) initialized = true;
  };
}

export function startSearchIndexer(database: Database, search: MeilisearchClient, onError: () => void) {
  const sync = createSearchIndexer(database, search);
  let active: Promise<void> | undefined;
  function poll() {
    if (active) return;
    active = sync().catch(onError).finally(() => { active = undefined; });
  }
  const timer = setInterval(poll, pollIntervalMs);
  timer.unref();
  poll();
  return async () => {
    clearInterval(timer);
    await active;
  };
}
