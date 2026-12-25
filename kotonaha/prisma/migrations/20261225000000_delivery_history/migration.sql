BEGIN;
ALTER TABLE "ArticleDelivery"
  ADD COLUMN "email" TEXT,
  ADD COLUMN "category" "SubscriptionCategory",
  ADD COLUMN "lastError" TEXT,
  ADD COLUMN "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "ArticleDelivery" AS d
SET "email" = s."email", "category" = s."category",
    "createdAt" = COALESCE(a."firstPublishedAt", d."sentAt", CURRENT_TIMESTAMP)
FROM "EmailSubscription" AS s, "Article" AS a
WHERE s."id" = d."subscriberId" AND a."id" = d."articleId";

ALTER TABLE "ArticleDelivery" ALTER COLUMN "email" SET NOT NULL, ALTER COLUMN "category" SET NOT NULL;
CREATE INDEX "ArticleDelivery_createdAt_articleId_subscriberId_idx"
  ON "ArticleDelivery"("createdAt", "articleId", "subscriberId");
COMMIT;
