-- docs/HACKATHON_SEASON_TEMPLATE_SPEC.md §9, AC-19: an institution's own season path templates.
-- Additive only: one new table with its indexes and foreign key. No existing table is altered.

CREATE TABLE "season_path_templates" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "pathJson" TEXT NOT NULL,
    "tasksJson" TEXT NOT NULL DEFAULT '[]',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "season_path_templates_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "season_path_templates_tenantId_updatedAt_idx" ON "season_path_templates"("tenantId", "updatedAt");

CREATE UNIQUE INDEX "season_path_templates_tenantId_code_key" ON "season_path_templates"("tenantId", "code");

ALTER TABLE "season_path_templates" ADD CONSTRAINT "season_path_templates_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
