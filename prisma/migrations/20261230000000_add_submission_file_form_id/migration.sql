ALTER TABLE "submission_files" ADD COLUMN IF NOT EXISTS "form_id" TEXT;
CREATE INDEX IF NOT EXISTS "submission_files_form_id_field_id_idx" ON "submission_files" ("form_id", "field_id");
