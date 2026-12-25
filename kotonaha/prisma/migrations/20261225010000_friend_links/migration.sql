CREATE TABLE "FriendLink" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "avatar" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FriendLink_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FriendLink_createdAt_id_idx" ON "FriendLink"("createdAt", "id");
