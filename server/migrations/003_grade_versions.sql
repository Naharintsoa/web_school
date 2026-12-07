ALTER TABLE grades ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION bump_grade_version() RETURNS trigger AS $$
BEGIN
  NEW.version := OLD.version + 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS grades_bump_version ON grades;
CREATE TRIGGER grades_bump_version BEFORE UPDATE ON grades
FOR EACH ROW EXECUTE FUNCTION bump_grade_version();
