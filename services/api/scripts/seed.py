"""Seed de demonstração: contas RBAC, 3 professores, 6 turmas e 80 alunos.

Determinístico (IDs uuid5 + RNG com semente fixa) e idempotente: pode rodar a cada
subida do container (RUN_SEED=true) sem duplicar registros.
"""

from __future__ import annotations

import os
import random
import unicodedata
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import (
    AttendanceRecord,
    AttendanceSession,
    AuditLog,
    ClassGroup,
    ConsentSignerRole,
    Enrollment,
    EnrollmentEndReason,
    EnrollmentStatus,
    Role,
    SchoolShift,
    Student,
    Teacher,
    User,
)
from app.models.enums import AttendanceStatus, SessionStatus
from app.services.academic_calendar import classify_range

SEED_NS = uuid.UUID("5eed0000-abda-4000-8000-000000000000")
STUDENT_COUNT = 80
TODAY = date(2026, 12, 18)
TERM_START = date(2026, 2, 2)

IDS = {
    "coordinator": uuid.UUID("11111111-1111-4111-8111-111111111111"),
    "analyst": uuid.UUID("99999999-9999-4999-8999-999999999999"),
}


def seed_id(kind: str, key: str | int) -> uuid.UUID:
    return uuid.uuid5(SEED_NS, f"{kind}:{key}")


@dataclass(frozen=True)
class TeacherSeed:
    key: str
    email: str
    display_name: str
    password: str
    cpf: str
    phone: str


@dataclass(frozen=True)
class ClassSeed:
    key: str
    name: str
    instrument: str
    teacher_key: str
    starts_at: str
    duration: int
    capacity: int
    size: int
    weekday: int  # date.weekday(): 0 = segunda


TEACHERS = [
    TeacherSeed("pedro", "pedro@musicalizar.abda", "Professor Pedro", "Pedro123!", "52998224725", "+5511990000001"),
    TeacherSeed("tiago", "tiago@musicalizar.abda", "Professor Tiago", "Tiago123!", "71428793860", "+5511990000002"),
    TeacherSeed("joao", "joao@musicalizar.abda", "Professor João", "Joao123!", "39053344705", "+5511990000003"),
]

CLASSES = [
    ClassSeed("violino-1", "Violino Iniciante", "Violino", "pedro", "14:00", 60, 16, 14, 0),
    ClassSeed("violino-2", "Violino Intermediário", "Violino", "pedro", "16:00", 60, 16, 13, 2),
    ClassSeed("flauta", "Flauta Doce", "Flauta", "tiago", "09:00", 50, 16, 14, 1),
    ClassSeed("cello", "Violoncelo", "Cello", "tiago", "15:00", 60, 14, 12, 3),
    ClassSeed("violao", "Violão", "Violão", "joao", "18:30", 60, 16, 14, 4),
    ClassSeed("piano", "Piano", "Piano", "joao", "10:00", 50, 15, 13, 1),
]

LESSON_CONTENT = [
    "Postura, respiração e aquecimento",
    "Leitura rítmica: semínimas e colcheias",
    "Escalas maiores e arpejos",
    "Repertório: Asa Branca",
    "Leitura de partitura em clave de sol",
    "Dinâmicas e expressão musical",
    "Ensaio coletivo por naipes",
    "Afinação e técnica de base",
    "Repertório: Trenzinho do Caipira",
    "Preparação para apresentação",
]
ATTENDANCE_WEIGHTS = [
    (AttendanceStatus.PRESENT, 82),
    (AttendanceStatus.LATE, 6),
    (AttendanceStatus.ABSENT, 9),
    (AttendanceStatus.EXCUSED, 3),
]
LOCAL_TZ = ZoneInfo("America/Sao_Paulo")
assert sum(c.size for c in CLASSES) == STUDENT_COUNT

FIRST_NAMES = [
    "Ana", "Beatriz", "Camila", "Daniela", "Eduarda", "Fernanda", "Gabriela", "Helena",
    "Isabela", "Júlia", "Larissa", "Manuela", "Natália", "Olívia", "Paula", "Rafaela",
    "Sofia", "Valentina", "Alice", "Laura", "Arthur", "Bernardo", "Caio", "Davi",
    "Enzo", "Felipe", "Gustavo", "Heitor", "Igor", "Lucas", "Matheus", "Nicolas",
    "Otávio", "Rafael", "Samuel", "Thiago", "Vinícius", "Miguel", "Gael", "Bruno",
]
SURNAMES = [
    "Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira", "Alves", "Pereira",
    "Lima", "Gomes", "Costa", "Ribeiro", "Martins", "Carvalho", "Almeida", "Lopes",
    "Soares", "Fernandes", "Vieira", "Barbosa", "Rocha", "Dias", "Nascimento", "Moreira",
]
GUARDIAN_FIRST = ["Maria", "José", "Cláudia", "Marcos", "Patrícia", "Ricardo", "Sandra", "Paulo"]
OSASCO_STREETS = [
    ("06010000", "Rua Antônio Agu", "Centro"),
    ("06018000", "Avenida dos Autonomistas", "Vila Yara"),
    ("06020010", "Rua Dona Primitiva Vianco", "Centro"),
    ("06053000", "Rua Narciso Sturlini", "Bela Vista"),
    ("06093000", "Avenida Getúlio Vargas", "Jardim Piratininga"),
    ("06142000", "Rua Pedro Rissato", "Rochdale"),
    ("06210000", "Avenida Maria Campos", "Bonfim"),
    ("06233000", "Rua Ari Barroso", "Presidente Altino"),
]


def cpf_with_check_digits(base9: str) -> str:
    digits = [int(d) for d in base9]
    for weight_start in (10, 11):
        total = sum(d * (weight_start - i) for i, d in enumerate(digits))
        rev = (total * 10) % 11
        digits.append(0 if rev == 10 else rev)
    return "".join(map(str, digits))


def random_cpf(rng: random.Random, used: set[str]) -> str:
    while True:
        base = f"{rng.randint(100_000_000, 999_999_999)}"
        if len(set(base)) == 1:
            continue
        cpf = cpf_with_check_digits(base)
        if cpf not in used:
            used.add(cpf)
            return cpf


def ascii_slug(text: str) -> str:
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()


def random_mobile(rng: random.Random) -> str:
    return f"+55119{rng.randint(10_000_000, 99_999_999)}"


def random_rg(rng: random.Random) -> str:
    n = rng.randint(10_000_000, 99_999_999)
    s = str(n)
    return f"{s[:2]}.{s[2:5]}.{s[5:8]}-{rng.randint(0, 9)}"


def upsert_user(db, *, id: uuid.UUID, email: str, role: Role, display_name: str, password: str) -> User:
    user = db.scalar(select(User).where(User.email == email))
    password_hash = hash_password(password)
    if user:
        user.password_hash = password_hash
        user.role = role
        user.display_name = display_name
        user.is_active = True
        return user
    user = User(
        id=id,
        email=email,
        password_hash=password_hash,
        role=role,
        display_name=display_name,
    )
    db.add(user)
    return user


def upsert_teacher(db, *, id: uuid.UUID, cpf: str, phone: str, **address) -> None:
    t = db.get(Teacher, id)
    if t:
        t.cpf = cpf
        t.phone_e164 = phone
        for k, v in address.items():
            setattr(t, k, v)
        return
    db.add(Teacher(id=id, cpf=cpf, phone_e164=phone, **address))


def build_student(rng: random.Random, index: int, used_cpfs: set[str], created_by: uuid.UUID, course: str) -> Student:
    first = FIRST_NAMES[index % len(FIRST_NAMES)]
    last1, last2 = rng.sample(SURNAMES, 2)
    full_name = f"{first} {last1} {last2}"
    is_minor = index % 5 != 0
    age = rng.randint(7, 17) if is_minor else rng.randint(18, 62)
    birth = date(TODAY.year - age, rng.randint(1, 11), rng.randint(1, 28))
    cep, street, neighborhood = rng.choice(OSASCO_STREETS)
    signed_at = datetime.combine(TERM_START - timedelta(days=rng.randint(1, 40)), datetime.min.time(), timezone.utc)

    guardian = None
    if is_minor:
        guardian = f"{rng.choice(GUARDIAN_FIRST)} {last1}"

    return Student(
        id=seed_id("student", index),
        full_name=full_name,
        cpf=random_cpf(rng, used_cpfs),
        rg=random_rg(rng),
        email=f"{ascii_slug(first)}.{ascii_slug(last1)}{index}@exemplo.com" if not is_minor or index % 3 == 0 else None,
        birth_date=birth,
        phone_e164=random_mobile(rng),
        alt_phone_e164=random_mobile(rng) if index % 4 == 0 else None,
        guardian_name=guardian,
        guardian_relationship=rng.choice(["Mãe", "Pai", "Avó", "Tia"]) if is_minor else None,
        guardian_rg=random_rg(rng) if is_minor else None,
        guardian_cpf=random_cpf(rng, used_cpfs) if is_minor else None,
        guardian_phone_e164=random_mobile(rng) if is_minor else None,
        course_or_workshop=course,
        school_shift=rng.choice(list(SchoolShift)),
        schedule_preference=rng.choice(["Segunda e quarta", "Terça e quinta", "Sexta", "Sábado manhã"]),
        class_location="Sede Instituto Abda — Osasco",
        cep=cep,
        address_street=street,
        address_number=str(rng.randint(10, 1500)),
        address_neighborhood=neighborhood,
        address_city="Osasco",
        address_uf="SP",
        whatsapp_opt_in=rng.random() < 0.75,
        lgpd_consent=True,
        enrollment_consent=True,
        consent_signer_role=ConsentSignerRole.LEGAL_GUARDIAN if is_minor else ConsentSignerRole.SELF,
        consent_signed_at=signed_at,
        consent_signed_place="Osasco - SP",
        signer_full_name=guardian or full_name,
        institute_representative_name="Coordenação Musicalizar",
        created_by_user_id=created_by,
    )


def enrollment_state(rng: random.Random, index: int) -> tuple[EnrollmentStatus, date | None, EnrollmentEndReason | None]:
    if index % 11 == 7:
        return EnrollmentStatus.PAUSED, None, None
    if index % 13 == 9:
        ended = TERM_START + timedelta(days=rng.randint(60, 200))
        return EnrollmentStatus.ENDED, ended, rng.choice([EnrollmentEndReason.DROPPED, EnrollmentEndReason.TRANSFERRED])
    return EnrollmentStatus.ACTIVE, None, None


def _attending_on(e: Enrollment, day: date) -> bool:
    if e.enrolled_at > day or (e.ended_at is not None and e.ended_at <= day):
        return False
    return not (e.status == EnrollmentStatus.PAUSED and day > TODAY - timedelta(days=45))


def seed_attendance(db, c: ClassSeed, created_by: uuid.UUID) -> int:
    """Uma aula por semana desde o início do semestre; feriados viram HOLIDAY e há cancelamentos raros."""
    rng = random.Random(f"attendance:{c.key}")
    class_id = seed_id("class", c.key)
    enrollments = db.scalars(select(Enrollment).where(Enrollment.class_group_id == class_id)).all()
    risk_students = {e.student_id for i, e in enumerate(enrollments) if i % 9 == 4 and e.status == EnrollmentStatus.ACTIVE}
    days = [d for d in classify_range(TERM_START, TODAY) if d.date.weekday() == c.weekday]
    held_days = [d.date for d in days if not d.is_holiday]
    last_three = set(held_days[-3:])
    created = 0
    for index, day in enumerate(days):
        session_id = seed_id("session", f"{c.key}:{day.date.isoformat()}")
        if db.get(AttendanceSession, session_id):
            continue
        delay_days = rng.choice([0] * 9 + [rng.randint(3, 6)])
        launched_on = min(day.date + timedelta(days=delay_days), TODAY)
        created_at = datetime.combine(launched_on, time(20, 0), LOCAL_TZ)
        session = AttendanceSession(
            id=session_id,
            class_group_id=class_id,
            session_date=day.date,
            duration_minutes=c.duration,
            created_by_user_id=created_by,
            created_at=created_at,
        )
        if day.is_holiday:
            session.status = SessionStatus.HOLIDAY
            session.status_reason = day.label
        elif rng.random() < 0.04 and day.date not in last_three:
            session.status = SessionStatus.CANCELLED
            session.status_reason = rng.choice(["Professor em formação", "Chuva forte / falta de energia"])
        else:
            session.status = SessionStatus.HELD
            session.content = LESSON_CONTENT[index % len(LESSON_CONTENT)]
            statuses, weights = zip(*ATTENDANCE_WEIGHTS)
            for e in enrollments:
                if not _attending_on(e, day.date):
                    continue
                status = rng.choices(statuses, weights)[0]
                if e.student_id in risk_students and day.date in last_three:
                    status = AttendanceStatus.ABSENT
                session.records.append(AttendanceRecord(student_id=e.student_id, status=status))
        db.add(session)
        created += 1
    return created


MIN_PROD_PASSWORD_LENGTH = 12


def account_password_resolver() -> Callable[[str], str]:
    """Senhas de demonstração só fora de produção; em produção exige SEED_ACCOUNT_PASSWORD."""
    override = os.environ.get("SEED_ACCOUNT_PASSWORD", "").strip()
    production = os.environ.get("APP_ENV", "development").strip().lower() == "production"
    if production and len(override) < MIN_PROD_PASSWORD_LENGTH:
        raise SystemExit(
            "APP_ENV=production: defina SEED_ACCOUNT_PASSWORD "
            f"(mín. {MIN_PROD_PASSWORD_LENGTH} caracteres) antes de rodar a seed."
        )
    if override:
        return lambda _demo: override
    return lambda demo: demo


def main() -> None:
    rng = random.Random(20261218)
    used_cpfs = {"11144477735", "86288366757"} | {t.cpf for t in TEACHERS}
    password_for = account_password_resolver()

    with SessionLocal() as db:
        coordinator = upsert_user(
            db,
            id=IDS["coordinator"],
            email="coord@musicalizar.abda",
            role=Role.COORDINATOR,
            display_name="Coordenação Abda",
            password=password_for("Coord123!"),
        )
        analyst = upsert_user(
            db,
            id=IDS["analyst"],
            email="analista@musicalizar.abda",
            role=Role.SYSTEM_ANALYST,
            display_name="Analista de Sistemas",
            password=password_for("Analyst123!"),
        )
        teacher_users: dict[str, User] = {}
        for t in TEACHERS:
            teacher_users[t.key] = upsert_user(
                db,
                id=seed_id("teacher", t.key),
                email=t.email,
                role=Role.TEACHER,
                display_name=t.display_name,
                password=password_for(t.password),
            )
        db.flush()

        upsert_teacher(db, id=coordinator.id, cpf="11144477735", phone="+5511990000010")
        upsert_teacher(db, id=analyst.id, cpf="86288366757", phone="+5511990000011")
        for t in TEACHERS:
            upsert_teacher(
                db,
                id=teacher_users[t.key].id,
                cpf=t.cpf,
                phone=t.phone,
                cep="06010000",
                address_street="Rua Antônio Agu",
                address_number="100",
                address_neighborhood="Centro",
                address_city="Osasco",
                address_uf="SP",
            )
        db.flush()

        for c in CLASSES:
            if not db.get(ClassGroup, seed_id("class", c.key)):
                teacher = teacher_users[c.teacher_key]
                db.add(
                    ClassGroup(
                        id=seed_id("class", c.key),
                        name=c.name,
                        teacher_id=teacher.id,
                        instrument_or_subject=c.instrument,
                        starts_at_local=c.starts_at,
                        duration_minutes=c.duration,
                        max_students=c.capacity,
                        created_by_user_id=teacher.id,
                    )
                )
        db.flush()

        index = 0
        for c in CLASSES:
            teacher = teacher_users[c.teacher_key]
            for _ in range(c.size):
                student = db.get(Student, seed_id("student", index))
                if not student:
                    student = build_student(rng, index, used_cpfs, teacher.id, c.instrument)
                    db.add(student)
                    db.flush()
                else:
                    used_cpfs.add(student.cpf)

                enrollment_id = seed_id("enrollment", index)
                if not db.get(Enrollment, enrollment_id):
                    status, ended_at, reason = enrollment_state(rng, index)
                    db.add(
                        Enrollment(
                            id=enrollment_id,
                            class_group_id=seed_id("class", c.key),
                            student_id=student.id,
                            status=status,
                            enrolled_at=TERM_START + timedelta(days=rng.randint(0, 30)),
                            ended_at=ended_at,
                            end_reason=reason,
                        )
                    )
                index += 1
        db.flush()

        sessions_created = sum(seed_attendance(db, c, teacher_users[c.teacher_key].id) for c in CLASSES)

        db.add(
            AuditLog(
                actor_user_id=coordinator.id,
                action="seed.completed",
                entity_type="system",
                meta={
                    "teachers": [t.email for t in TEACHERS],
                    "classes": [c.name for c in CLASSES],
                    "students": STUDENT_COUNT,
                },
            )
        )
        db.commit()
        print(
            f"Seed OK — {len(TEACHERS)} professores, {len(CLASSES)} turmas, {STUDENT_COUNT} alunos, "
            f"{sessions_created} aulas novas"
        )


if __name__ == "__main__":
    main()
