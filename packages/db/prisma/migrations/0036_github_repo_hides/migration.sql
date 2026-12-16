-- docs/SHOWCASE_GITHUB_SPEC.md and the learner showcase: repos a learner has hidden from their showcase.
-- Additive only: one new table with its indexes and foreign keys. No existing table is altered.
-- Generated from the schema diff (prisma 5.22.0). NOT applied by hand: prisma migrate deploy runs it in the production deploy, after the owner's OK.
-- Numbered 0036: 0033 is reserved by InterviewIQ; 0034 and 0035 are the season and builder tables.

CREATE TABLE "github_repo_hides" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "github_repo_hides_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "github_repo_hides_tenantId_userId_idx" ON "github_repo_hides"("tenantId", "userId");

CREATE UNIQUE INDEX "github_repo_hides_userId_fullName_key" ON "github_repo_hides"("userId", "fullName");

ALTER TABLE "github_repo_hides" ADD CONSTRAINT "github_repo_hides_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "github_repo_hides" ADD CONSTRAINT "github_repo_hides_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

