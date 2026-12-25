BEGIN;

CREATE TABLE "SiteSettings" (
    "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
    "blogName" TEXT,
    "ownerName" TEXT,
    "avatarUrl" TEXT,
    "introductionMarkdown" TEXT,
    "introUpdatedAt" TIMESTAMPTZ(3),
    "aboutMarkdown" TEXT
);

-- NULL fields inherit the deployment's existing environment configuration.
INSERT INTO "SiteSettings" ("id") VALUES (1);

COMMIT;
