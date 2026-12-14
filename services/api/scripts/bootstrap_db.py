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
]


def main() -> None:
    with engine.begin() as conn:
        for ddl in ENUM_DDL:
            conn.execute(text(ddl))
        Base.metadata.create_all(bind=conn)
    print("DB schema ready")


if __name__ == "__main__":
    main()
