-- docs/HACKATHON_SEASON_TEMPLATE_SPEC.md §3.5, AC-14: a learner's progress through season path activities.
-- Additive only: one new table with its indexes and foreign keys. No existing table is altered.
-- The path content itself lives in hackathon_seasons."configJson" under "path", so no column is added there.

CREATE TABLE "season_activity_progress" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "activityKey" TEXT NOT NULL,
    "seen" TEXT NOT NULL DEFAULT '[]',
    "completedAt" TIMESTAMP(3),
    "xp" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "season_activity_progress_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "season_activity_progress_tenantId_userId_idx" ON "season_activity_progress"("tenantId", "userId");

CREATE UNIQUE INDEX "season_activity_progress_seasonId_userId_activityKey_key" ON "season_activity_progress"("seasonId", "userId", "activityKey");

ALTER TABLE "season_activity_progress" ADD CONSTRAINT "season_activity_progress_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "season_activity_progress" ADD CONSTRAINT "season_activity_progress_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "hackathon_seasons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "season_activity_progress" ADD CONSTRAINT "season_activity_progress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
