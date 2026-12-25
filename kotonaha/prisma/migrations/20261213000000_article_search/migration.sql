BEGIN;

CREATE TABLE "ArticleSearchJob" (
    "articleId" UUID NOT NULL,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "queuedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArticleSearchJob_pkey" PRIMARY KEY ("articleId")
);

CREATE INDEX "ArticleSearchJob_queuedAt_articleId_idx" ON "ArticleSearchJob"("queuedAt", "articleId");

CREATE FUNCTION "enqueue_article_search_job"("targetId" UUID) RETURNS void
LANGUAGE sql SET search_path FROM CURRENT AS $$
    INSERT INTO "ArticleSearchJob" ("articleId") VALUES ("targetId")
    ON CONFLICT ("articleId") DO UPDATE
    SET "revision" = "ArticleSearchJob"."revision" + 1, "queuedAt" = clock_timestamp();
$$;

CREATE FUNCTION "enqueue_article_search_change"() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD."firstPublishedAt" IS NOT NULL THEN
            PERFORM "enqueue_article_search_job"(OLD."id");
        END IF;
    ELSIF NEW."firstPublishedAt" IS NOT NULL OR OLD."firstPublishedAt" IS NOT NULL THEN
        PERFORM "enqueue_article_search_job"(NEW."id");
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER "Article_enqueue_search_on_change"
AFTER UPDATE OF "firstPublishedAt", "tags" ON "Article" FOR EACH ROW
WHEN (OLD."firstPublishedAt" IS DISTINCT FROM NEW."firstPublishedAt" OR OLD."tags" IS DISTINCT FROM NEW."tags")
EXECUTE FUNCTION "enqueue_article_search_change"();

CREATE TRIGGER "Article_enqueue_search_on_delete"
AFTER DELETE ON "Article" FOR EACH ROW
EXECUTE FUNCTION "enqueue_article_search_change"();

CREATE FUNCTION "enqueue_article_translation_search_change"() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD."publishedAt" IS NOT NULL THEN
            PERFORM "enqueue_article_search_job"(OLD."articleId");
        END IF;
    ELSIF NEW."publishedAt" IS NOT NULL OR (TG_OP = 'UPDATE' AND OLD."publishedAt" IS NOT NULL) THEN
        PERFORM "enqueue_article_search_job"(NEW."articleId");
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER "ArticleTranslation_enqueue_search_on_write"
AFTER INSERT OR UPDATE OF "publishedAt", "title", "markdown" OR DELETE ON "ArticleTranslation" FOR EACH ROW
EXECUTE FUNCTION "enqueue_article_translation_search_change"();

INSERT INTO "ArticleSearchJob" ("articleId")
SELECT "id" FROM "Article" WHERE "firstPublishedAt" IS NOT NULL;

COMMIT;
