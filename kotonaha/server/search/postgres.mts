import type { Database } from "../database.mjs";

export async function searchPublishedArticles(database: Database, query: string, limit: number, offset: number) {
  const words = [...new Set(query.split(/\s+/u))];
  const [{ ids, total }] = await database.$queryRaw<{ ids: string[]; total: bigint }[]>`
    WITH terms AS (
      SELECT DISTINCT lower(word) AS word FROM unnest(${words}::text[]) AS word
    ), published AS (
      SELECT article."id", article."firstPublishedAt",
        lower(coalesce(array_to_string(article."tags", ' '), '')) AS tags,
        content.titles, content.markdown
      FROM "Article" AS article
      CROSS JOIN LATERAL (
        SELECT lower(coalesce(string_agg("title", ' '), '')) AS titles,
          lower(string_agg("markdown", ' ')) AS markdown
        FROM "ArticleTranslation"
        WHERE "articleId" = article."id" AND "publishedAt" IS NOT NULL
      ) AS content
      WHERE article."firstPublishedAt" IS NOT NULL AND content.markdown IS NOT NULL
    ), matches AS (
      SELECT "id", "firstPublishedAt", relevance.score
      FROM published
      CROSS JOIN LATERAL (
        SELECT sum(CASE
          WHEN strpos(titles, word) > 0 THEN 3
          WHEN strpos(tags, word) > 0 THEN 2
          WHEN strpos(markdown, word) > 0 THEN 1
          ELSE 0
        END) AS score,
        bool_and(strpos(titles, word) > 0 OR strpos(tags, word) > 0 OR strpos(markdown, word) > 0) AS matches_all
        FROM terms
      ) AS relevance
      WHERE relevance.matches_all
    )
    SELECT ARRAY(
      SELECT "id" FROM matches ORDER BY score DESC, "firstPublishedAt" DESC, "id" DESC
      LIMIT ${limit} OFFSET ${offset}
    ) AS ids, (SELECT count(*) FROM matches) AS total
  `;
  return { hits: ids.map((id) => ({ id })), estimatedTotalHits: Number(total) };
}
