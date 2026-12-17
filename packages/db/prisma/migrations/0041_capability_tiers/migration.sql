-- docs/CAPABILITY_PLACEMENT_SPEC.md §4: skill ratings (self and placement), advanced tier templates, and tier assignments.
-- Additive only: three new tables with their indexes and foreign keys. No existing table is altered.
-- Matches the schema diff (prisma 5.22.0). Applied by prisma migrate deploy in the production deploy, after the owner's OK.

CREATE TABLE "skill_ratings" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "skill" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skill_ratings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "level_tiers" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "skill" TEXT NOT NULL,
    "threshold" INTEGER NOT NULL DEFAULT 70,
    "rules" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "level_tiers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tier_assignments" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "setById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tier_assignments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "skill_ratings_tenantId_userId_idx" ON "skill_ratings"("tenantId", "userId");

CREATE UNIQUE INDEX "skill_ratings_tenantId_userId_skill_source_key" ON "skill_ratings"("tenantId", "userId", "skill", "source");

CREATE UNIQUE INDEX "level_tiers_tenantId_levelId_key" ON "level_tiers"("tenantId", "levelId");

CREATE INDEX "tier_assignments_tenantId_levelId_idx" ON "tier_assignments"("tenantId", "levelId");

CREATE UNIQUE INDEX "tier_assignments_tenantId_userId_levelId_key" ON "tier_assignments"("tenantId", "userId", "levelId");

ALTER TABLE "skill_ratings" ADD CONSTRAINT "skill_ratings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skill_ratings" ADD CONSTRAINT "skill_ratings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "level_tiers" ADD CONSTRAINT "level_tiers_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "level_tiers" ADD CONSTRAINT "level_tiers_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "levels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tier_assignments" ADD CONSTRAINT "tier_assignments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tier_assignments" ADD CONSTRAINT "tier_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tier_assignments" ADD CONSTRAINT "tier_assignments_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "levels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
