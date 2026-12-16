-- docs/CAPABILITY_CLAIMS_SPEC.md §4.1: skill claims from a learner's resume (mapped results only, never the document).
-- Additive only: one new table with its indexes and foreign keys. No existing table is altered.
-- Generated from the schema diff (prisma 5.22.0). Applied by prisma migrate deploy in the production deploy, after the owner's OK.
-- Numbered 0037: 0036 is the hidden-repos table.

CREATE TABLE "skill_claims" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "skill" TEXT NOT NULL,
    "levelCode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skill_claims_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "skill_claims_tenantId_userId_idx" ON "skill_claims"("tenantId", "userId");

CREATE UNIQUE INDEX "skill_claims_tenantId_userId_skill_levelCode_source_key" ON "skill_claims"("tenantId", "userId", "skill", "levelCode", "source");

ALTER TABLE "skill_claims" ADD CONSTRAINT "skill_claims_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skill_claims" ADD CONSTRAINT "skill_claims_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
