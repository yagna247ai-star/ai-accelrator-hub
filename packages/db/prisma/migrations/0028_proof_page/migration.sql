-- docs/SKILL_ELEVATION_SPEC.md: opt-in public Proof Page. Safe to run twice.
CREATE TABLE IF NOT EXISTS "public_profiles" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "handle" TEXT NOT NULL,
  "published" BOOLEAN NOT NULL DEFAULT false,
  "searchable" BOOLEAN NOT NULL DEFAULT false,
  "headline" TEXT NOT NULL DEFAULT '',
  "linkedinUrl" TEXT,
  "devUrl" TEXT,
  "kaggleUrl" TEXT,
  "blogUrl" TEXT,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "public_profiles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "public_profiles_userId_key" ON "public_profiles"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "public_profiles_handle_key" ON "public_profiles"("handle");
DO $$ BEGIN
  ALTER TABLE "public_profiles" ADD CONSTRAINT "public_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
