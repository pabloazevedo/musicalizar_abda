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
]


def main() -> None:
    with engine.begin() as conn:
        for ddl in ENUM_DDL:
            conn.execute(text(ddl))
        Base.metadata.create_all(bind=conn)
        for ddl in STUDENT_COLUMN_DDL:
            conn.execute(text(ddl))
    print("DB schema ready")


if __name__ == "__main__":
    main()
