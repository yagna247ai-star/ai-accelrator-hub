-- docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md: a cohort follows one course. Additive and optional, so the code that is live now keeps working
-- (it never reads the column), and cohorts made before this have no course.
ALTER TABLE "cohorts" ADD COLUMN IF NOT EXISTS "journeyId" TEXT;
CREATE INDEX IF NOT EXISTS "cohorts_journeyId_idx" ON "cohorts"("journeyId");
DO $$ BEGIN
  ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "journeys"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
