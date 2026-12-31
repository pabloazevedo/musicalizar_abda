"""Fixtures compartilhadas — unit + integration."""

from __future__ import annotations

import os
import uuid
from collections.abc import Callable, Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select, text
from sqlalchemy.orm import Session, sessionmaker

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+psycopg://musicalizar:musicalizar@localhost:5432/musicalizar",
)
os.environ.setdefault("JWT_ACCESS_SECRET", "test-access-secret-0123456789abcdef")
os.environ.setdefault("UPLOADS_DIR", "/tmp/musicalizar-abda-uploads")

from app.core.rate_limit import login_throttle  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Student, Teacher, User  # noqa: E402
from app.models.enums import Role  # noqa: E402
from app.routers.settings import whatsapp_test_throttle  # noqa: E402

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

VALID_CPFS = [
    "52998224725",
    "71428793860",
    "39053344705",
    "15350946056",
    "11144477735",
    "86288366757",
    "45317828791",
]


def _db_available(url: str) -> bool:
    try:
        eng = create_engine(url, pool_pre_ping=True)
        with eng.connect() as conn:
            conn.execute(text("SELECT 1"))
        eng.dispose()
        return True
    except Exception:  # noqa: BLE001
        return False


def _cpf_check_digits(base9: str) -> str:
    def digit(nums: str) -> str:
        total = sum(int(n) * w for n, w in zip(nums, range(len(nums) + 1, 1, -1)))
        rem = total % 11
        return "0" if rem < 2 else str(11 - rem)

    d1 = digit(base9)
    d2 = digit(base9 + d1)
    return d1 + d2


def _generate_cpf(seed: int) -> str:
    base = f"{seed % 1_000_000_000:09d}"
    if base == base[0] * 9:
        base = f"{(seed + 1) % 1_000_000_000:09d}"
    return base + _cpf_check_digits(base)


def allocate_cpf(db: Session, used: set[str]) -> str:
    candidates = list(VALID_CPFS) + [_generate_cpf(10_000 + i) for i in range(200)]
    for cpf in candidates:
        if cpf in used:
            continue
        if db.scalar(select(Teacher.id).where(Teacher.cpf == cpf)):
            continue
        if db.scalar(select(Student.id).where(Student.cpf == cpf)):
            continue
        used.add(cpf)
        return cpf
    raise RuntimeError("Sem CPF de teste disponível na pool")


@pytest.fixture(autouse=True)
def _reset_login_throttle() -> Generator[None, None, None]:
    login_throttle.clear()
    whatsapp_test_throttle.clear()
    yield
    login_throttle.clear()
    whatsapp_test_throttle.clear()


@pytest.fixture(scope="session")
def database_url() -> str:
    return os.environ["DATABASE_URL"]


@pytest.fixture(scope="session")
def engine(database_url: str):
    if not _db_available(database_url):
        pytest.skip(f"Postgres indisponível em {database_url}")
    eng = create_engine(database_url, pool_pre_ping=True)
    with eng.begin() as conn:
        for ddl in ENUM_DDL:
            conn.execute(text(ddl))
        Base.metadata.create_all(bind=conn)
        for ddl in STUDENT_COLUMN_DDL:
            conn.execute(text(ddl))
        for ddl in ONDA1_COLUMN_DDL:
            conn.execute(text(ddl))
        conn.execute(text('ALTER TABLE calendar_breaks ADD COLUMN IF NOT EXISTS class_group_id UUID'))
    yield eng
    eng.dispose()


@pytest.fixture()
def db(engine) -> Generator[Session, None, None]:
    """Sessão com SAVEPOINT: commits da API não escapam o rollback do teste."""
    connection = engine.connect()
    transaction = connection.begin()
    SessionLocal = sessionmaker(bind=connection, autoflush=False, autocommit=False)
    session = SessionLocal()
    session.begin_nested()

    @event.listens_for(session, "after_transaction_end")
    def _restart_savepoint(sess: Session, trans) -> None:  # noqa: ANN001
        if trans.nested and not trans._parent.nested:  # noqa: SLF001
            sess.begin_nested()

    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def client(db: Session) -> Generator[TestClient, None, None]:
    def _override() -> Generator[Session, None, None]:
        yield db

    app.dependency_overrides[get_db] = _override
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def cpf_pool(db: Session) -> Callable[[], str]:
    used: set[str] = set()

    def _next() -> str:
        return allocate_cpf(db, used)

    return _next


@pytest.fixture()
def staff_coord(db: Session, cpf_pool: Callable[[], str]) -> User:
    uid = uuid.uuid4()
    user = User(
        id=uid,
        email=f"coord.{uid.hex[:8]}@test.abda",
        display_name="Coord Teste",
        password_hash=hash_password("CoordTest1!"),
        role=Role.COORDINATOR,
        is_active=True,
    )
    db.add(user)
    db.flush()
    db.add(Teacher(id=uid, cpf=cpf_pool(), phone_e164="+5511997000001"))
    db.flush()
    return user


@pytest.fixture()
def teacher_user(db: Session, cpf_pool: Callable[[], str]) -> User:
    uid = uuid.uuid4()
    user = User(
        id=uid,
        email=f"teacher.{uid.hex[:8]}@test.abda",
        display_name="Prof Teste",
        password_hash=hash_password("TeacherT1!"),
        role=Role.TEACHER,
        is_active=True,
    )
    db.add(user)
    db.flush()
    db.add(Teacher(id=uid, cpf=cpf_pool(), phone_e164="+5511997000002"))
    db.flush()
    return user


def auth_header(client: TestClient, email: str, password: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["data"]["accessToken"]
    return {"Authorization": f"Bearer {token}"}
