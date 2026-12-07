ALTER TABLE students ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION bump_student_version() RETURNS trigger AS $$
BEGIN
  NEW.version := OLD.version + 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS students_bump_version ON students;
CREATE TRIGGER students_bump_version BEFORE UPDATE ON students
FOR EACH ROW EXECUTE FUNCTION bump_student_version();
