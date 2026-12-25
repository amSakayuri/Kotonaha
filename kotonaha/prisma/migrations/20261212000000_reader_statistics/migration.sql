BEGIN;

-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "viewCount" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "SiteTraffic" (
    "id" INTEGER NOT NULL,
    "totalVisits" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "SiteTraffic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteVisitorPresence" (
    "visitorId" UUID NOT NULL,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SiteVisitorPresence_pkey" PRIMARY KEY ("visitorId")
);

-- CreateTable
CREATE TABLE "ArticleReaderPresence" (
    "articleId" UUID NOT NULL,
    "visitorId" UUID NOT NULL,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ArticleReaderPresence_pkey" PRIMARY KEY ("articleId","visitorId")
);

-- CreateIndex
CREATE INDEX "SiteVisitorPresence_lastSeenAt_idx" ON "SiteVisitorPresence"("lastSeenAt");

-- CreateIndex
CREATE INDEX "ArticleReaderPresence_lastSeenAt_idx" ON "ArticleReaderPresence"("lastSeenAt");

-- AddForeignKey
ALTER TABLE "ArticleReaderPresence" ADD CONSTRAINT "ArticleReaderPresence_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SiteTraffic" ADD CONSTRAINT "SiteTraffic_singleton_check" CHECK ("id" = 1);
INSERT INTO "SiteTraffic" ("id") VALUES (1);

COMMIT;
