-- docs/HACKATHON_INDIVIDUAL_SPEC.md: hackathon projects belong to one person, not to a team.
-- Safe to run twice. Nothing is dropped or deleted: old teams, their members and their entries stay as they are ("userId" is empty for them).

ALTER TABLE "hackathon_entries" ADD COLUMN IF NOT EXISTS "userId" TEXT;
ALTER TABLE "hackathon_entries" ALTER COLUMN "teamId" DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "hackathon_entries_hackathonId_userId_key" ON "hackathon_entries"("hackathonId", "userId");
CREATE INDEX IF NOT EXISTS "hackathon_entries_userId_idx" ON "hackathon_entries"("userId");

DO $$ BEGIN
  ALTER TABLE "hackathon_entries" ADD CONSTRAINT "hackathon_entries_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
