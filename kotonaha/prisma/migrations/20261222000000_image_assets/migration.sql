CREATE TABLE "ImageAsset" (
    "id" UUID PRIMARY KEY,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "ImageAsset_createdAt_id_idx" ON "ImageAsset"("createdAt", "id");
