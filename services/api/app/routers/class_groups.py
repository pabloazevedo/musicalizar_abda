from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.access import assert_class_group_access
from app.core.deps import get_current_user
from app.core.rbac import AuthUser, can_own_class_groups, is_staff
from app.db.session import get_db
from app.models import (
    AttendanceRecord,
    AttendanceSession,
    ClassGroup,
    Enrollment,
    EnrollmentStatus,
    Student,
    Teacher,
)
from app.models.enums import AttendanceStatus
from app.schemas.common import (
    CreateAttendanceIn,
    CreateClassGroupIn,
    CreateEnrollmentIn,
    UpdateEnrollmentIn,
)
from app.services.serialize import (
    attendance_session_public,
    class_group_public,
    enrollment_public,
)
from app.services.student_consent import is_study_authorized

router = APIRouter(tags=["class-groups"])


@router.post("/class-groups", status_code=201)
def create_class_group(
    dto: CreateClassGroupIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    teacher_id = dto.teacherId
    if teacher_id:
        if not is_staff(user) and str(teacher_id) != user.user_id:
            raise HTTPException(
                status_code=403, detail={"code": "FORBIDDEN", "message": "Cannot assign other teacher"}
            )
        if not db.get(Teacher, teacher_id):
            raise HTTPException(
                status_code=403,
                detail={"code": "FORBIDDEN", "message": "teacherId não possui perfil docente"},
            )
    elif can_own_class_groups(user):
        teacher_id = UUID(user.user_id)
    elif is_staff(user):
        raise HTTPException(
            status_code=403,
            detail={
                "code": "FORBIDDEN",
                "message": "Informe teacherId ou vincule um perfil de professor à sua conta para criar turma",
            },
        )
    else:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Perfil de professor necessário para criar turma"},
        )

    cg = ClassGroup(
        name=dto.name,
        instrument_or_subject=dto.instrumentOrSubject,
        weekday=dto.weekday,
        starts_at_local=dto.startsAtLocal,
        teacher_id=teacher_id,  # type: ignore[arg-type]
        created_by_user_id=UUID(user.user_id),
    )
    db.add(cg)
    db.commit()
    db.refresh(cg)
    return {"data": class_group_public(cg)}


@router.get("/class-groups")
def list_class_groups(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    q = select(ClassGroup).order_by(ClassGroup.name)
    if not is_staff(user):
        q = q.where(ClassGroup.teacher_id == UUID(user.user_id), ClassGroup.is_active.is_(True))
    rows = db.scalars(q).all()
    data = [class_group_public(cg) for cg in rows]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.get("/class-groups/{class_group_id}")
def get_class_group(
    class_group_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    cg = assert_class_group_access(db, user, class_group_id)
    return {"data": class_group_public(cg)}


@router.get("/class-groups/{class_group_id}/enrollments")
def list_enrollments(
    class_group_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_class_group_access(db, user, class_group_id)
    rows = db.scalars(
        select(Enrollment)
        .where(Enrollment.class_group_id == class_group_id)
        .options(joinedload(Enrollment.student))
        .order_by(Enrollment.created_at)
    ).all()
    data = [enrollment_public(e) for e in rows]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.post("/class-groups/{class_group_id}/enrollments", status_code=201)
def enroll(
    class_group_id: UUID,
    dto: CreateEnrollmentIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_class_group_access(db, user, class_group_id)
    student = db.get(Student, dto.studentId)
    if not student:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Aluno não encontrado"})
    if not is_study_authorized(student):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "VALIDATION_ERROR",
                "message": (
                    "Aluno sem autorização de estudo/LGPD completa. "
                    "Menores precisam de assinatura do responsável; maiores, do próprio aluno."
                ),
            },
        )
    existing = db.scalar(
        select(Enrollment).where(
            Enrollment.class_group_id == class_group_id,
            Enrollment.student_id == dto.studentId,
            Enrollment.status == EnrollmentStatus.ACTIVE,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "Already enrolled"})

    e = Enrollment(
        class_group_id=class_group_id,
        student_id=dto.studentId,
        status=EnrollmentStatus.ACTIVE,
        enrolled_at=dto.enrolledAt,
    )
    db.add(e)
    db.commit()
    e = db.scalar(
        select(Enrollment).where(Enrollment.id == e.id).options(joinedload(Enrollment.student))
    )
    return {"data": enrollment_public(e)}  # type: ignore[arg-type]


@router.patch("/enrollments/{enrollment_id}")
def update_enrollment(
    enrollment_id: UUID,
    dto: UpdateEnrollmentIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    e = db.get(Enrollment, enrollment_id)
    if not e:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Enrollment not found"})
    assert_class_group_access(db, user, e.class_group_id)
    e.status = dto.status
    e.ended_at = dto.endedAt
    db.commit()
    e = db.scalar(
        select(Enrollment).where(Enrollment.id == enrollment_id).options(joinedload(Enrollment.student))
    )
    return {"data": enrollment_public(e)}  # type: ignore[arg-type]


@router.get("/class-groups/{class_group_id}/attendance-sessions")
def list_attendance(
    class_group_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
):
    assert_class_group_access(db, user, class_group_id)
    q = (
        select(AttendanceSession)
        .where(AttendanceSession.class_group_id == class_group_id)
        .options(joinedload(AttendanceSession.records))
        .order_by(AttendanceSession.session_date.desc())
    )
    if from_date:
        q = q.where(AttendanceSession.session_date >= from_date)
    if to_date:
        q = q.where(AttendanceSession.session_date <= to_date)
    rows = db.scalars(q).unique().all()
    data = [attendance_session_public(s) for s in rows]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.post("/class-groups/{class_group_id}/attendance-sessions", status_code=201)
def create_attendance(
    class_group_id: UUID,
    dto: CreateAttendanceIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_class_group_access(db, user, class_group_id)
    active_ids = {
        str(x)
        for x in db.scalars(
            select(Enrollment.student_id).where(
                Enrollment.class_group_id == class_group_id,
                Enrollment.status == EnrollmentStatus.ACTIVE,
            )
        ).all()
    }
    for record in dto.records:
        if str(record.studentId) not in active_ids:
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "VALIDATION_ERROR",
                    "message": f"Student {record.studentId} is not actively enrolled",
                },
            )

    existing = db.scalar(
        select(AttendanceSession).where(
            AttendanceSession.class_group_id == class_group_id,
            AttendanceSession.session_date == dto.sessionDate,
        )
    )
    notes = dto.notes.strip() if dto.notes and dto.notes.strip() else None

    if existing:
        existing.notes = notes
        for record in dto.records:
            rec = db.scalar(
                select(AttendanceRecord).where(
                    AttendanceRecord.session_id == existing.id,
                    AttendanceRecord.student_id == record.studentId,
                )
            )
            rnotes = record.notes.strip() if record.notes and record.notes.strip() else None
            if rec:
                rec.status = AttendanceStatus(record.status.value)
                rec.notes = rnotes
            else:
                db.add(
                    AttendanceRecord(
                        session_id=existing.id,
                        student_id=record.studentId,
                        status=AttendanceStatus(record.status.value),
                        notes=rnotes,
                    )
                )
        db.commit()
        session = db.scalar(
            select(AttendanceSession)
            .where(AttendanceSession.id == existing.id)
            .options(joinedload(AttendanceSession.records))
        )
    else:
        session = AttendanceSession(
            class_group_id=class_group_id,
            session_date=dto.sessionDate,
            notes=notes,
            created_by_user_id=UUID(user.user_id),
        )
        db.add(session)
        db.flush()
        for record in dto.records:
            rnotes = record.notes.strip() if record.notes and record.notes.strip() else None
            db.add(
                AttendanceRecord(
                    session_id=session.id,
                    student_id=record.studentId,
                    status=AttendanceStatus(record.status.value),
                    notes=rnotes,
                )
            )
        db.commit()
        session = db.scalar(
            select(AttendanceSession)
            .where(AttendanceSession.id == session.id)
            .options(joinedload(AttendanceSession.records))
        )

    return {"data": attendance_session_public(session)}  # type: ignore[arg-type]
