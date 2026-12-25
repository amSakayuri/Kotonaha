BEGIN;

-- Preserve links issued before administrators could change the recipient.
ALTER TABLE "EmailSubscription" ADD COLUMN "linkId" UUID;
UPDATE "EmailSubscription" SET "linkId" = "id";
ALTER TABLE "EmailSubscription" ALTER COLUMN "linkId" SET NOT NULL;
CREATE UNIQUE INDEX "EmailSubscription_linkId_key" ON "EmailSubscription"("linkId");

COMMIT;
