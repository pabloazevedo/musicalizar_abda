"""Seed fixtures (parity with former prisma/seed.ts)."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import (
    Assessment,
    AuditLog,
    ClassGroup,
    ConsentSignerRole,
    Enrollment,
    EnrollmentStatus,
    Role,
    SchoolShift,
    Student,
    Teacher,
    User,
)

IDS = {
    "coordinator": uuid.UUID("11111111-1111-4111-8111-111111111111"),
    "teacherA": uuid.UUID("22222222-2222-4222-8222-222222222222"),
    "teacherB": uuid.UUID("33333333-3333-4333-8333-333333333333"),
    "analyst": uuid.UUID("99999999-9999-4999-8999-999999999999"),
    "studentA": uuid.UUID("44444444-4444-4444-8444-444444444444"),
    "studentB": uuid.UUID("55555555-5555-4555-8555-555555555555"),
    "classA": uuid.UUID("66666666-6666-4666-8666-666666666666"),
    "classB": uuid.UUID("77777777-7777-4777-8777-777777777777"),
    "assessmentA": uuid.UUID("88888888-8888-4888-8888-888888888888"),
}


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


def main() -> None:
    with SessionLocal() as db:
        coordinator = upsert_user(
            db,
            id=IDS["coordinator"],
            email="coord@musicalizar.abda",
            role=Role.COORDINATOR,
            display_name="Coordenação Abda",
            password="Coord123!",
        )
        teacher_a = upsert_user(
            db,
            id=IDS["teacherA"],
            email="teacher.a@musicalizar.abda",
            role=Role.TEACHER,
            display_name="Professora Ana",
            password="TeacherA123!",
        )
        teacher_b = upsert_user(
            db,
            id=IDS["teacherB"],
            email="teacher.b@musicalizar.abda",
            role=Role.TEACHER,
            display_name="Professor Bruno",
            password="TeacherB123!",
        )
        analyst = upsert_user(
            db,
            id=IDS["analyst"],
            email="analista@musicalizar.abda",
            role=Role.SYSTEM_ANALYST,
            display_name="Analista de Sistemas",
            password="Analyst123!",
        )
        db.flush()

        upsert_teacher(
            db,
            id=teacher_a.id,
            cpf="52998224725",
            phone="+5511990000001",
            cep="01310100",
            address_street="Avenida Paulista",
            address_number="1000",
            address_neighborhood="Bela Vista",
            address_city="São Paulo",
            address_uf="SP",
        )
        upsert_teacher(
            db,
            id=teacher_b.id,
            cpf="71428793860",
            phone="+5511990000002",
            cep="22041080",
            address_street="Avenida Atlântica",
            address_number="200",
            address_neighborhood="Copacabana",
            address_city="Rio de Janeiro",
            address_uf="RJ",
        )
        upsert_teacher(db, id=coordinator.id, cpf="11144477735", phone="+5511990000010")
        upsert_teacher(db, id=analyst.id, cpf="86288366757", phone="+5511990000011")

        student_a = db.get(Student, IDS["studentA"])
        if not student_a:
            student_a = Student(
                id=IDS["studentA"],
                full_name="Aluno da Ana",
                cpf="39053344705",
                rg="12.345.678-9",
                email="aluno.ana@email.com",
                birth_date=date(2012, 5, 10),
                phone_e164="+5511991111111",
                alt_phone_e164="+5511991111113",
                guardian_name="Maria Silva",
                guardian_relationship="Mãe",
                guardian_rg="98.765.432-1",
                guardian_cpf="11144477735",
                guardian_phone_e164="+5511991111112",
                course_or_workshop="Violão",
                school_shift=SchoolShift.AFTERNOON,
                schedule_preference="Terça e quinta, 14h",
                class_location="Sede Instituto Abda",
                cep="01310100",
                address_street="Rua Augusta",
                address_number="50",
                address_neighborhood="Consolação",
                address_city="São Paulo",
                address_uf="SP",
                whatsapp_opt_in=True,
                lgpd_consent=True,
                enrollment_consent=True,
                consent_signer_role=ConsentSignerRole.LEGAL_GUARDIAN,
                consent_signed_at=datetime.now(timezone.utc),
                consent_signed_place="São Paulo - SP",
                signer_full_name="Maria Silva",
                institute_representative_name="Coordenação Musicalizar",
                created_by_user_id=teacher_a.id,
            )
            db.add(student_a)
        else:
            student_a.cpf = "39053344705"

        student_b = db.get(Student, IDS["studentB"])
        if not student_b:
            db.add(
                Student(
                    id=IDS["studentB"],
                    full_name="Aluno do Bruno",
                    cpf="15350946056",
                    rg="11.222.333-4",
                    birth_date=date(2000, 1, 15),
                    phone_e164="+5511992222222",
                    course_or_workshop="Teclado",
                    school_shift=SchoolShift.EVENING,
                    schedule_preference="Segunda, 19h",
                    class_location="Sede Instituto Abda",
                    cep="22041080",
                    address_street="Rua Barata Ribeiro",
                    address_number="100",
                    address_neighborhood="Copacabana",
                    address_city="Rio de Janeiro",
                    address_uf="RJ",
                    whatsapp_opt_in=False,
                    lgpd_consent=True,
                    enrollment_consent=True,
                    consent_signer_role=ConsentSignerRole.SELF,
                    consent_signed_at=datetime.now(timezone.utc),
                    consent_signed_place="Rio de Janeiro - RJ",
                    signer_full_name="Aluno do Bruno",
                    institute_representative_name="Coordenação Musicalizar",
                    created_by_user_id=teacher_b.id,
                )
            )

        if not db.get(ClassGroup, IDS["classA"]):
            db.add(
                ClassGroup(
                    id=IDS["classA"],
                    name="Violão Ana",
                    teacher_id=teacher_a.id,
                    instrument_or_subject="Violão",
                    created_by_user_id=teacher_a.id,
                )
            )
        if not db.get(ClassGroup, IDS["classB"]):
            db.add(
                ClassGroup(
                    id=IDS["classB"],
                    name="Teclado Bruno",
                    teacher_id=teacher_b.id,
                    instrument_or_subject="Teclado",
                    created_by_user_id=teacher_b.id,
                )
            )
        db.flush()

        if not db.scalar(
            select(Enrollment).where(
                Enrollment.class_group_id == IDS["classA"],
                Enrollment.student_id == IDS["studentA"],
                Enrollment.status == EnrollmentStatus.ACTIVE,
            )
        ):
            db.add(
                Enrollment(
                    class_group_id=IDS["classA"],
                    student_id=IDS["studentA"],
                    status=EnrollmentStatus.ACTIVE,
                    enrolled_at=date(2026, 3, 1),
                )
            )
        if not db.scalar(
            select(Enrollment).where(
                Enrollment.class_group_id == IDS["classB"],
                Enrollment.student_id == IDS["studentB"],
                Enrollment.status == EnrollmentStatus.ACTIVE,
            )
        ):
            db.add(
                Enrollment(
                    class_group_id=IDS["classB"],
                    student_id=IDS["studentB"],
                    status=EnrollmentStatus.ACTIVE,
                    enrolled_at=date(2026, 3, 1),
                )
            )

        if not db.get(Assessment, IDS["assessmentA"]):
            db.add(
                Assessment(
                    id=IDS["assessmentA"],
                    student_id=IDS["studentA"],
                    teacher_id=teacher_a.id,
                    class_group_id=IDS["classA"],
                    assessed_at=date(2026, 3, 2),
                    score=Decimal("8.5"),
                    rubric_label="Ritmo",
                    comment="Bom progresso",
                )
            )

        db.add(
            AuditLog(
                actor_user_id=coordinator.id,
                action="seed.completed",
                entity_type="system",
                meta={
                    "teachers": [teacher_a.email, teacher_b.email],
                    "analyst": analyst.email,
                    "roles": ["COORDINATOR", "TEACHER", "SYSTEM_ANALYST"],
                },
            )
        )
        db.commit()
        print("Seed OK — RBAC fixtures ready (coord / teacher / analyst)")


if __name__ == "__main__":
    main()
