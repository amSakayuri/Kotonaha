-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "deletedAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "ArticleTranslation" ADD COLUMN     "scheduledAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "ArticleVersion" (
    "id" UUID NOT NULL,
    "articleId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "ArticleVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ArticleVersion_articleId_createdAt_id_idx" ON "ArticleVersion"("articleId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Article_deletedAt_id_idx" ON "Article"("deletedAt", "id");

-- CreateIndex
CREATE INDEX "ArticleTranslation_scheduledAt_idx" ON "ArticleTranslation"("scheduledAt");

-- AddForeignKey
ALTER TABLE "ArticleVersion" ADD CONSTRAINT "ArticleVersion_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;
