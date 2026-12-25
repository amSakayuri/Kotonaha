-- CreateTable
CREATE TABLE "AdminLogin" (
    "id" UUID NOT NULL,
    "userId" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminLogin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdminLogin_userId_createdAt_id_idx" ON "AdminLogin"("userId", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "AdminLogin" ADD CONSTRAINT "AdminLogin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
