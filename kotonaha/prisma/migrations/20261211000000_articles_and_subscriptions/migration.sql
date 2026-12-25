BEGIN;

-- CreateEnum
CREATE TYPE "ArticleType" AS ENUM ('short', 'discussion', 'novel', 'essay');

-- CreateEnum
CREATE TYPE "ArticleLanguage" AS ENUM ('zh', 'en');

-- CreateEnum
CREATE TYPE "SubscriptionCategory" AS ENUM ('technical', 'literary');

-- CreateTable
CREATE TABLE "Novel" (
    "id" UUID NOT NULL,
    "titleZh" TEXT NOT NULL,
    "titleEn" TEXT,

    CONSTRAINT "Novel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Article" (
    "id" UUID NOT NULL,
    "type" "ArticleType" NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL,
    "tags" TEXT[],
    "novelId" UUID,
    "volume" INTEGER,
    "chapter" INTEGER,
    "firstPublishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Article_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArticleTranslation" (
    "articleId" UUID NOT NULL,
    "language" "ArticleLanguage" NOT NULL,
    "title" TEXT,
    "markdown" TEXT NOT NULL,
    "publishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ArticleTranslation_pkey" PRIMARY KEY ("articleId","language")
);

-- CreateTable
CREATE TABLE "EmailSubscription" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "category" "SubscriptionCategory" NOT NULL,
    "confirmedAt" TIMESTAMPTZ(3),
    "confirmationSentAt" TIMESTAMPTZ(3),

    CONSTRAINT "EmailSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArticleDelivery" (
    "articleId" UUID NOT NULL,
    "subscriberId" UUID NOT NULL,
    "language" "ArticleLanguage" NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMPTZ(3),

    CONSTRAINT "ArticleDelivery_pkey" PRIMARY KEY ("articleId","subscriberId")
);

-- CreateTable
CREATE TABLE "SmtpSettings" (
    "id" INTEGER NOT NULL,
    "host" TEXT NOT NULL,
    "port" INTEGER NOT NULL,
    "secure" BOOLEAN NOT NULL,
    "username" TEXT NOT NULL,
    "encryptedPassword" TEXT NOT NULL,
    "fromAddress" TEXT NOT NULL,

    CONSTRAINT "SmtpSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Article_date_id_idx" ON "Article"("date", "id");

-- CreateIndex
CREATE INDEX "Article_type_date_id_idx" ON "Article"("type", "date", "id");

-- CreateIndex
CREATE INDEX "Article_firstPublishedAt_idx" ON "Article"("firstPublishedAt");

-- CreateIndex
CREATE INDEX "Article_tags_idx" ON "Article" USING GIN ("tags");

-- CreateIndex
CREATE UNIQUE INDEX "Article_novelId_volume_chapter_key" ON "Article"("novelId", "volume", "chapter");

-- CreateIndex
CREATE INDEX "EmailSubscription_category_confirmedAt_idx" ON "EmailSubscription"("category", "confirmedAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailSubscription_email_category_key" ON "EmailSubscription"("email", "category");

-- CreateIndex
CREATE INDEX "ArticleDelivery_subscriberId_idx" ON "ArticleDelivery"("subscriberId");

-- CreateIndex
CREATE INDEX "ArticleDelivery_sentAt_nextAttemptAt_idx" ON "ArticleDelivery"("sentAt", "nextAttemptAt");

-- AddForeignKey
ALTER TABLE "Article" ADD CONSTRAINT "Article_novelId_fkey" FOREIGN KEY ("novelId") REFERENCES "Novel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleTranslation" ADD CONSTRAINT "ArticleTranslation_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleDelivery" ADD CONSTRAINT "ArticleDelivery_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleDelivery" ADD CONSTRAINT "ArticleDelivery_subscriberId_fkey" FOREIGN KEY ("subscriberId") REFERENCES "EmailSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Article" ADD CONSTRAINT "Article_novel_position_check" CHECK (
    ("type" = 'novel' AND "novelId" IS NOT NULL AND "volume" IS NOT NULL AND "chapter" IS NOT NULL AND "volume" > 0 AND "chapter" > 0)
    OR
    ("type" <> 'novel' AND "novelId" IS NULL AND "volume" IS NULL AND "chapter" IS NULL)
);

ALTER TABLE "SmtpSettings" ADD CONSTRAINT "SmtpSettings_singleton_check" CHECK ("id" = 1);

COMMIT;
