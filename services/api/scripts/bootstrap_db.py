"""Ensure schema exists (compatible with prior Prisma migrations)."""

from sqlalchemy import text

from app.db.base import Base
from app.db.session import engine
import app.models  # noqa: F401


ENUM_DDL = [
    """DO $$ BEGIN
      CREATE TYPE "Role" AS ENUM ('COORDINATOR', 'TEACHER', 'SYSTEM_ANALYST');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "EnrollmentStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ENDED');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "NoticeSegment" AS ENUM ('MY_STUDENTS', 'CLASS_GROUP', 'EXPLICIT_PHONES');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "MessageJobStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "SchoolShift" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING', 'FULL_DAY');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "ConsentSignerRole" AS ENUM ('SELF', 'LEGAL_GUARDIAN');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "StudentDocumentKind" AS ENUM ('REGISTRATION_FORM', 'SOCIAL_RECORD');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "SessionStatus" AS ENUM ('HELD', 'CANCELLED', 'HOLIDAY', 'MAKEUP');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "EnrollmentEndReason" AS ENUM ('COMPLETED', 'DROPPED', 'TRANSFERRED', 'OTHER');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
    """DO $$ BEGIN
      CREATE TYPE "CalendarBreakKind" AS ENUM ('SERVICE_PAUSE', 'ACTIVITY_SUSPENSION', 'OTHER');
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
]

# Compat: se o enum antigo já existia com SCHOOL_RECESS, acrescenta SERVICE_PAUSE
CALENDAR_BREAK_DDL = [
    """DO $$ BEGIN
      ALTER TYPE "CalendarBreakKind" ADD VALUE IF NOT EXISTS 'SERVICE_PAUSE';
    EXCEPTION WHEN others THEN null; END $$;""",
    'ALTER TABLE calendar_breaks ADD COLUMN IF NOT EXISTS class_group_id UUID',
    """DO $$ BEGIN
      ALTER TABLE calendar_breaks
        ADD CONSTRAINT calendar_breaks_class_group_id_fkey
        FOREIGN KEY (class_group_id) REFERENCES class_groups(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$;""",
]

# create_all não altera tabelas existentes — colunas novas do cadastro enriquecido
STUDENT_COLUMN_DDL = [
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS rg VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS alt_phone_e164 VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS guardian_relationship VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS guardian_rg VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS course_or_workshop VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS school_shift "SchoolShift"',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS schedule_preference VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS class_location VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS lgpd_consent BOOLEAN NOT NULL DEFAULT false',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS enrollment_consent BOOLEAN NOT NULL DEFAULT false',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS consent_signer_role "ConsentSignerRole"',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS consent_signed_at TIMESTAMPTZ',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS consent_signed_place VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS signer_full_name VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS institute_representative_name VARCHAR',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ',
    'ALTER TABLE students ADD COLUMN IF NOT EXISTS anonymized_at TIMESTAMPTZ',
]

ONDA1_COLUMN_DDL = [
    'ALTER TABLE class_groups ADD COLUMN IF NOT EXISTS duration_minutes INTEGER',
    'ALTER TABLE class_groups ADD COLUMN IF NOT EXISTS max_students INTEGER',
    'ALTER TABLE class_groups ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ',
    'ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS end_reason "EnrollmentEndReason"',
    'ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS end_reason_notes TEXT',
    """DO $$ BEGIN
      ALTER TABLE attendance_sessions ADD COLUMN status "SessionStatus" NOT NULL DEFAULT 'HELD';
    EXCEPTION WHEN duplicate_column THEN null; END $$;""",
    'ALTER TABLE attendance_sessions ADD COLUMN IF NOT EXISTS status_reason VARCHAR',
    'ALTER TABLE attendance_sessions ADD COLUMN IF NOT EXISTS duration_minutes INTEGER',
    'ALTER TABLE attendance_sessions ADD COLUMN IF NOT EXISTS content TEXT',
    'ALTER TABLE attendance_sessions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ',
    'ALTER TABLE assessments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW()',
    'UPDATE assessments SET updated_at = created_at WHERE updated_at IS NULL',
]

# Troca CASCADE → RESTRICT para preservar evidência de prestação de contas
FK_RESTRICT_DDL = [
    """
    DO $$
    DECLARE
      r RECORD;
    BEGIN
      FOR r IN
        SELECT con.conname, rel.relname AS table_name
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        WHERE con.contype = 'f'
          AND con.confdeltype = 'c'
          AND rel.relname IN (
            'enrollments',
            'attendance_sessions',
            'attendance_records',
            'student_documents',
            'assessments'
          )
      LOOP
        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', r.table_name, r.conname);
      END LOOP;
    END $$;
    """,
    """
    DO $$ BEGIN
      ALTER TABLE enrollments
        ADD CONSTRAINT enrollments_class_group_id_fkey
        FOREIGN KEY (class_group_id) REFERENCES class_groups(id) ON DELETE RESTRICT;
    EXCEPTION WHEN duplicate_object THEN null; END $$;
    """,
    """
    DO $$ BEGIN
      ALTER TABLE enrollments
        ADD CONSTRAINT enrollments_student_id_fkey
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
    EXCEPTION WHEN duplicate_object THEN null; END $$;
    """,
    """
    DO $$ BEGIN
      ALTER TABLE attendance_sessions
        ADD CONSTRAINT attendance_sessions_class_group_id_fkey
        FOREIGN KEY (class_group_id) REFERENCES class_groups(id) ON DELETE RESTRICT;
    EXCEPTION WHEN duplicate_object THEN null; END $$;
    """,
    """
    DO $$ BEGIN
      ALTER TABLE attendance_records
        ADD CONSTRAINT attendance_records_session_id_fkey
        FOREIGN KEY (session_id) REFERENCES attendance_sessions(id) ON DELETE RESTRICT;
    EXCEPTION WHEN duplicate_object THEN null; END $$;
    """,
    """
    DO $$ BEGIN
      ALTER TABLE attendance_records
        ADD CONSTRAINT attendance_records_student_id_fkey
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
    EXCEPTION WHEN duplicate_object THEN null; END $$;
    """,
    """
    DO $$ BEGIN
      ALTER TABLE student_documents
        ADD CONSTRAINT student_documents_student_id_fkey
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
    EXCEPTION WHEN duplicate_object THEN null; END $$;
    """,
    """
    DO $$ BEGIN
      ALTER TABLE assessments
        ADD CONSTRAINT assessments_student_id_fkey
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
    EXCEPTION WHEN duplicate_object THEN null; END $$;
    """,
]


def main() -> None:
    with engine.begin() as conn:
        for ddl in ENUM_DDL:
            conn.execute(text(ddl))
        Base.metadata.create_all(bind=conn)
        for ddl in STUDENT_COLUMN_DDL:
            conn.execute(text(ddl))
        for ddl in ONDA1_COLUMN_DDL:
            conn.execute(text(ddl))
        for ddl in CALENDAR_BREAK_DDL:
            conn.execute(text(ddl))
        for ddl in FK_RESTRICT_DDL:
            conn.execute(text(ddl))
    print("DB schema ready")


if __name__ == "__main__":
    main()
