-- docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md: Idea Lab and Report a Problem.
-- Additive only: seven new tables, their indexes and foreign keys, and three badge rows. No table is altered or dropped,
-- so the code that is live now keeps working (it never reads them). Safe to run twice.
-- NOT applied by hand: `prisma migrate deploy` runs it inside the production deploy, after Vishal's OK.

CREATE TABLE IF NOT EXISTS "ideas" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "area" TEXT NOT NULL DEFAULT 'other',
  "status" TEXT NOT NULL DEFAULT 'new',
  "declineReason" TEXT,
  "publicNote" TEXT,
  "shippedNote" TEXT,
  "shippedAt" TIMESTAMP(3),
  "mergedIntoId" TEXT,
  "voteCount" INTEGER NOT NULL DEFAULT 0,
  "cohortId" TEXT,
  "hiddenAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ideas_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ideas_tenantId_status_voteCount_idx" ON "ideas"("tenantId", "status", "voteCount");
CREATE INDEX IF NOT EXISTS "ideas_tenantId_createdAt_idx" ON "ideas"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "ideas_tenantId_authorId_idx" ON "ideas"("tenantId", "authorId");
CREATE INDEX IF NOT EXISTS "ideas_mergedIntoId_idx" ON "ideas"("mergedIntoId");

CREATE TABLE IF NOT EXISTS "idea_votes" (
  "id" TEXT NOT NULL,
  "ideaId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "idea_votes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "idea_votes_ideaId_userId_key" ON "idea_votes"("ideaId", "userId");
CREATE INDEX IF NOT EXISTS "idea_votes_userId_idx" ON "idea_votes"("userId");

CREATE TABLE IF NOT EXISTS "idea_status_events" (
  "id" TEXT NOT NULL,
  "ideaId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "idea_status_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idea_status_events_ideaId_createdAt_idx" ON "idea_status_events"("ideaId", "createdAt");

CREATE TABLE IF NOT EXISTS "issue_reports" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "reporterId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "actual" TEXT NOT NULL,
  "expected" TEXT,
  "severity" TEXT NOT NULL DEFAULT 'minor',
  "status" TEXT NOT NULL DEFAULT 'open',
  "pageUrl" TEXT,
  "role" TEXT,
  "device" TEXT,
  "lastError" TEXT,
  "assigneeId" TEXT,
  "releaseRef" TEXT,
  "fixedAt" TIMESTAMP(3),
  "verifiedAt" TIMESTAMP(3),
  "reopenCount" INTEGER NOT NULL DEFAULT 0,
  "blockerAlertedAt" TIMESTAMP(3),
  "confirmXpAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "issue_reports_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "issue_reports_tenantId_status_severity_idx" ON "issue_reports"("tenantId", "status", "severity");
CREATE INDEX IF NOT EXISTS "issue_reports_tenantId_reporterId_createdAt_idx" ON "issue_reports"("tenantId", "reporterId", "createdAt");
CREATE INDEX IF NOT EXISTS "issue_reports_tenantId_assigneeId_idx" ON "issue_reports"("tenantId", "assigneeId");

-- Internal notes for staff only. Kept out of issue_reports so no learner query can reach them by accident.
CREATE TABLE IF NOT EXISTS "issue_notes" (
  "id" TEXT NOT NULL,
  "issueId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "issue_notes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "issue_notes_issueId_createdAt_idx" ON "issue_notes"("issueId", "createdAt");

CREATE TABLE IF NOT EXISTS "issue_status_events" (
  "id" TEXT NOT NULL,
  "issueId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "issue_status_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "issue_status_events_issueId_createdAt_idx" ON "issue_status_events"("issueId", "createdAt");

-- Links an existing upload to an idea or a report (kind is 'idea' or 'issue'; parentId is that row's id).
CREATE TABLE IF NOT EXISTS "feedback_files" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "parentId" TEXT NOT NULL,
  "fileId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feedback_files_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "feedback_files_kind_parentId_fileId_key" ON "feedback_files"("kind", "parentId", "fileId");
CREATE INDEX IF NOT EXISTS "feedback_files_parentId_idx" ON "feedback_files"("parentId");

DO $$ BEGIN
  ALTER TABLE "ideas" ADD CONSTRAINT "ideas_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "idea_votes" ADD CONSTRAINT "idea_votes_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "ideas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "idea_status_events" ADD CONSTRAINT "idea_status_events_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "ideas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "issue_reports" ADD CONSTRAINT "issue_reports_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "issue_notes" ADD CONSTRAINT "issue_notes_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "issue_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "issue_status_events" ADD CONSTRAINT "issue_status_events_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "issue_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "feedback_files" ADD CONSTRAINT "feedback_files_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "files"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- The three contribution badges (global rows, as the other badges). Conditions are read by lib/domain/badges.ts.
INSERT INTO "badges" ("id", "code", "name", "tier", "icon", "condition", "xpBonus")
VALUES ('badge_idea_spark', 'idea-spark', 'Idea Spark', 'bronze', '💡', '{"type":"ideas_submitted","gte":1}', 0)
ON CONFLICT ("code") DO NOTHING;
INSERT INTO "badges" ("id", "code", "name", "tier", "icon", "condition", "xpBonus")
VALUES ('badge_bug_hunter', 'bug-hunter', 'Bug Hunter', 'bronze', '🐞', '{"type":"issues_confirmed","gte":1}', 0)
ON CONFLICT ("code") DO NOTHING;
INSERT INTO "badges" ("id", "code", "name", "tier", "icon", "condition", "xpBonus")
VALUES ('badge_shaper', 'shaper', 'Shaper', 'silver', '🛠️', '{"type":"ideas_shipped","gte":3}', 0)
ON CONFLICT ("code") DO NOTHING;
