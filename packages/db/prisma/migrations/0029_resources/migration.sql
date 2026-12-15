-- docs/RESOURCES_MODULE_SPEC.md P1b: the learner's own improvement actions. Additive; safe to run twice.
CREATE TABLE IF NOT EXISTS "improvement_actions" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "levelId" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'learner',
  "status" TEXT NOT NULL DEFAULT 'open',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "doneAt" TIMESTAMP(3),
  CONSTRAINT "improvement_actions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "improvement_actions_tenantId_userId_levelId_idx" ON "improvement_actions"("tenantId", "userId", "levelId");
DO $$ BEGIN
  ALTER TABLE "improvement_actions" ADD CONSTRAINT "improvement_actions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
