-- docs/HACKATHON_GUEST_SPEC.md §4: outsiders who join only for a hackathon.
-- Additive only, and safe to run twice: one role row, one new table, two nullable columns. Nothing is dropped or deleted.

INSERT INTO "roles" ("id", "code", "name", "description", "createdAt")
VALUES ('role_hackathon_guest', 'hackathon_guest', 'Hackathon Guest', 'Outsider who joined only for a hackathon', CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

CREATE TABLE IF NOT EXISTS "hackathon_guests" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hackathonId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "via" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hackathon_guests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "hackathon_guests_hackathonId_userId_key" ON "hackathon_guests"("hackathonId", "userId");
CREATE INDEX IF NOT EXISTS "hackathon_guests_tenantId_userId_idx" ON "hackathon_guests"("tenantId", "userId");

DO $$ BEGIN
  ALTER TABLE "hackathon_guests" ADD CONSTRAINT "hackathon_guests_hackathonId_fkey" FOREIGN KEY ("hackathonId") REFERENCES "hackathons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "hackathons" ADD COLUMN IF NOT EXISTS "guestJoinCode" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "hackathons_guestJoinCode_key" ON "hackathons"("guestJoinCode");

ALTER TABLE "invitations" ADD COLUMN IF NOT EXISTS "hackathonId" TEXT;
