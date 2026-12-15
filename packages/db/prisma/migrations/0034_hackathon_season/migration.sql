-- docs/specs/HACKATHON_MODULES_SPEC.md (AC-15): optional six-week Hackathon Season settings.
-- Additive only: one new table, its indexes and two foreign keys. The "hackathons" table is not touched, so
-- weekend hackathons (no season row) keep working exactly as today. Safe to run twice.
-- NOT applied by hand: `prisma migrate deploy` runs it inside the production deploy, after Vishal's OK.
-- Numbered 0034 because 0033 is reserved by the InterviewIQ branch.

CREATE TABLE IF NOT EXISTS "hackathon_seasons" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "hackathonId" TEXT NOT NULL,
  "templateVersion" TEXT NOT NULL,
  "configJson" TEXT NOT NULL,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "hackathon_seasons_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hackathon_seasons_hackathonId_key" ON "hackathon_seasons"("hackathonId");
CREATE INDEX IF NOT EXISTS "hackathon_seasons_tenantId_publishedAt_idx" ON "hackathon_seasons"("tenantId", "publishedAt");

DO $$ BEGIN
  ALTER TABLE "hackathon_seasons" ADD CONSTRAINT "hackathon_seasons_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "hackathon_seasons" ADD CONSTRAINT "hackathon_seasons_hackathonId_fkey" FOREIGN KEY ("hackathonId") REFERENCES "hackathons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
