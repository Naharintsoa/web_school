CREATE TABLE IF NOT EXISTS exam_documents (
  id TEXT PRIMARY KEY,
  request_key TEXT NOT NULL UNIQUE,
  subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  school TEXT NOT NULL,
  school_year TEXT NOT NULL,
  grade TEXT NOT NULL,
  term SMALLINT NOT NULL CHECK (term IN (1, 2, 3)),
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  checksum TEXT NOT NULL,
  content BYTEA NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  uploaded_by TEXT NOT NULL,
  legacy_uploaded_at TIMESTAMPTZ,
  legacy_uploaded_by TEXT,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_exam_documents_subject_school ON exam_documents (subject_id, school, school_year);
