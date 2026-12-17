-- docs/HACKATHON_SEASON_PROJECT_SPEC.md §4, AC-11: project values and proof tries for step activities.
-- Additive only: two new tables with indexes and foreign keys. No existing table is altered.

CREATE TABLE "season_learner_values" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "valuesJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "season_learner_values_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "season_step_proofs" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "activityKey" TEXT NOT NULL,
    "step" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "score" INTEGER,
    "passed" BOOLEAN NOT NULL DEFAULT false,
    "feedbackJson" TEXT NOT NULL DEFAULT '{}',
    "checkedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "season_step_proofs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "season_learner_values_seasonId_userId_key" ON "season_learner_values"("seasonId", "userId");
CREATE INDEX "season_learner_values_tenantId_userId_idx" ON "season_learner_values"("tenantId", "userId");
CREATE INDEX "season_step_proofs_seasonId_userId_activityKey_step_idx" ON "season_step_proofs"("seasonId", "userId", "activityKey", "step");
CREATE INDEX "season_step_proofs_tenantId_createdAt_idx" ON "season_step_proofs"("tenantId", "createdAt");

ALTER TABLE "season_learner_values" ADD CONSTRAINT "season_learner_values_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "season_learner_values" ADD CONSTRAINT "season_learner_values_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "hackathon_seasons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "season_learner_values" ADD CONSTRAINT "season_learner_values_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "season_step_proofs" ADD CONSTRAINT "season_step_proofs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "season_step_proofs" ADD CONSTRAINT "season_step_proofs_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "hackathon_seasons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "season_step_proofs" ADD CONSTRAINT "season_step_proofs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
