-- docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md §6: Hackathon Builder tables.
-- Additive only: two new tables with their indexes and foreign keys. No existing table is altered.
-- Generated from the schema diff (prisma 5.22.0). NOT applied by hand: prisma migrate deploy runs it in the production deploy, after the owner's OK.
-- Numbered 0035: 0033 is reserved by InterviewIQ, 0034 is the season table.

CREATE TABLE "hackathon_builds" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hackathonId" TEXT NOT NULL,
    "templateCode" TEXT NOT NULL,
    "templateVersion" TEXT NOT NULL,
    "teamSizeMin" INTEGER NOT NULL,
    "teamSizeMax" INTEGER NOT NULL,
    "partsJson" TEXT NOT NULL,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hackathon_builds_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "hackathon_challenges" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hackathonId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "bodyMd" TEXT NOT NULL DEFAULT '',
    "points" INTEGER NOT NULL,
    "releaseAt" TIMESTAMP(3) NOT NULL,
    "answerKeyJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hackathon_challenges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "hackathon_builds_hackathonId_key" ON "hackathon_builds"("hackathonId");

CREATE INDEX "hackathon_builds_tenantId_publishedAt_idx" ON "hackathon_builds"("tenantId", "publishedAt");

CREATE INDEX "hackathon_challenges_tenantId_hackathonId_idx" ON "hackathon_challenges"("tenantId", "hackathonId");

CREATE UNIQUE INDEX "hackathon_challenges_hackathonId_day_position_key" ON "hackathon_challenges"("hackathonId", "day", "position");

ALTER TABLE "hackathon_builds" ADD CONSTRAINT "hackathon_builds_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "hackathon_builds" ADD CONSTRAINT "hackathon_builds_hackathonId_fkey" FOREIGN KEY ("hackathonId") REFERENCES "hackathons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "hackathon_challenges" ADD CONSTRAINT "hackathon_challenges_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "hackathon_challenges" ADD CONSTRAINT "hackathon_challenges_hackathonId_fkey" FOREIGN KEY ("hackathonId") REFERENCES "hackathons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

