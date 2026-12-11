CREATE TABLE IF NOT EXISTS backups (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by TEXT,
  size_bytes BIGINT NOT NULL,
  sha256 TEXT NOT NULL,
  app_version TEXT,
  schema_version INTEGER NOT NULL,
  format_version INTEGER NOT NULL,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  content BYTEA NOT NULL
);

CREATE TABLE IF NOT EXISTS backup_history (
  id BIGSERIAL PRIMARY KEY,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  action TEXT NOT NULL,
  backup_id TEXT,
  filename TEXT,
  performed_by TEXT,
  status TEXT NOT NULL,
  details TEXT
);

CREATE INDEX IF NOT EXISTS idx_backup_history_occurred_at ON backup_history (occurred_at DESC);
