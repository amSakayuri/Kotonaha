BEGIN;

ALTER TABLE "SiteTraffic" ADD COLUMN "totalVisitors" BIGINT NOT NULL DEFAULT 0;

CREATE TABLE "SiteVisitor" (
    "visitorId" UUID PRIMARY KEY
);

-- Only the browser IDs still present at upgrade time can be recovered.
INSERT INTO "SiteVisitor" ("visitorId")
SELECT "visitorId" FROM "SiteVisitorPresence"
UNION
SELECT "visitorId" FROM "ArticleReaderPresence";

UPDATE "SiteTraffic" SET "totalVisitors" = (SELECT count(*) FROM "SiteVisitor") WHERE "id" = 1;

CREATE TABLE "OnlineSample" (
    "time" TIMESTAMPTZ(3) PRIMARY KEY,
    "online" INTEGER NOT NULL CHECK ("online" >= 0)
);

COMMIT;
