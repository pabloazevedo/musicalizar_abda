from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.access import assert_student_access
from app.core.br_validators import age_from_birth_date
from app.core.deps import get_current_user
from app.core.rbac import AuthUser, is_staff
from app.db.session import get_db
from app.models import AuditLog, Enrollment, EnrollmentStatus, Student
from app.schemas.common import (
    CreateStudentIn,
    UpdateStudentIn,
    address_dict,
    assert_address_complete,
)
from app.services.serialize import student_public

router = APIRouter(prefix="/students", tags=["students"])


def _assert_minor_guardian(dto: CreateStudentIn | UpdateStudentIn) -> None:
    if not dto.birthDate:
        return
    if age_from_birth_date(dto.birthDate) < 18:
        if not dto.guardianName or not dto.guardianPhoneE164:
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "VALIDATION_ERROR",
                    "message": "Responsável obrigatório para menor de 18 anos",
                },
            )


@router.post("", status_code=201)
def create_student(
    dto: CreateStudentIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    _assert_minor_guardian(dto)
    try:
        assert_address_complete(dto)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": str(exc)}) from exc

    if db.scalar(select(Student).where(Student.cpf == dto.cpf)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "CPF já cadastrado"})

    student = Student(
        full_name=dto.fullName.strip(),
        cpf=dto.cpf,
        email=dto.email.lower().strip() if dto.email else None,
        birth_date=dto.birthDate,
        phone_e164=dto.phoneE164,
        guardian_name=dto.guardianName.strip() if dto.guardianName else None,
        guardian_cpf=dto.guardianCpf,
        guardian_phone_e164=dto.guardianPhoneE164,
        whatsapp_opt_in=bool(dto.whatsappOptIn),
        notes=dto.notes,
        created_by_user_id=UUID(user.user_id),
        **address_dict(dto),
    )
    db.add(student)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=UUID(user.user_id),
            action="student.create",
            entity_type="student",
            entity_id=student.id,
        )
    )
    db.commit()
    db.refresh(student)
    return {"data": student_public(student)}


@router.get("")
def list_students(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    if is_staff(user):
        rows = db.scalars(select(Student).order_by(Student.full_name)).all()
    else:
        rows = db.scalars(
            select(Student)
            .where(
                or_(
                    Student.created_by_user_id == UUID(user.user_id),
                    Student.enrollments.any(
                        (Enrollment.status == EnrollmentStatus.ACTIVE)
                        & (Enrollment.class_group.has(teacher_id=UUID(user.user_id)))
                    ),
                )
            )
            .order_by(Student.full_name)
        ).all()
    data = [student_public(s) for s in rows]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.get("/{student_id}")
def get_student(
    student_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    student = assert_student_access(db, user, student_id)
    return {"data": student_public(student)}


@router.patch("/{student_id}")
def update_student(
    student_id: UUID,
    dto: UpdateStudentIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    student = assert_student_access(db, user, student_id)
    try:
        assert_address_complete(dto)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": str(exc)}) from exc

    birth = dto.birthDate if dto.birthDate is not None else student.birth_date
    if birth and age_from_birth_date(birth) < 18:
        gname = dto.guardianName if dto.guardianName is not None else student.guardian_name
        gphone = (
            dto.guardianPhoneE164
            if dto.guardianPhoneE164 is not None
            else student.guardian_phone_e164
        )
        if not gname or not gphone:
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "VALIDATION_ERROR",
                    "message": "Responsável obrigatório para menor de 18 anos",
                },
            )

    if dto.cpf and dto.cpf != student.cpf:
        if db.scalar(select(Student).where(Student.cpf == dto.cpf, Student.id != student_id)):
            raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "CPF já cadastrado"})
        student.cpf = dto.cpf

    if dto.fullName is not None:
        student.full_name = dto.fullName.strip()
    if dto.email is not None:
        student.email = dto.email.lower().strip()
    if dto.birthDate is not None:
        student.birth_date = dto.birthDate
    if dto.phoneE164 is not None:
        student.phone_e164 = dto.phoneE164
    if dto.guardianName is not None:
        student.guardian_name = dto.guardianName.strip() or None
    if dto.guardianCpf is not None:
        student.guardian_cpf = dto.guardianCpf
    if dto.guardianPhoneE164 is not None:
        student.guardian_phone_e164 = dto.guardianPhoneE164
    if dto.whatsappOptIn is not None:
        student.whatsapp_opt_in = dto.whatsappOptIn
    if dto.notes is not None:
        student.notes = dto.notes
    for k, v in address_dict(dto).items():
        setattr(student, k, v)

    db.commit()
    db.refresh(student)
    return {"data": student_public(student)}
