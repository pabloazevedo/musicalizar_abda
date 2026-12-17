from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.access import assert_class_group_access, assert_student_access
from app.core.deps import get_current_user
from app.core.rbac import AuthUser, can_own_class_groups, is_staff
from app.db.session import get_db
from app.models import Assessment, ClassGroup, Enrollment, Teacher
from app.schemas.common import (
    CreateAssessmentIn,
    CreateAssessmentsBatchIn,
    UpdateAssessmentIn,
)
from app.services.serialize import assessment_public

router = APIRouter(prefix="/assessments", tags=["assessments"])

_LOAD = (joinedload(Assessment.student), joinedload(Assessment.class_group))


def _resolve_teacher_id(dto_teacher_id: UUID | None, user: AuthUser, db: Session) -> UUID:
    if dto_teacher_id:
        if not is_staff(user) and str(dto_teacher_id) != user.user_id:
            raise HTTPException(
                status_code=403,
                detail={"code": "FORBIDDEN", "message": "Cannot assign other teacher"},
            )
        if not db.get(Teacher, dto_teacher_id):
            raise HTTPException(
                status_code=403,
                detail={"code": "FORBIDDEN", "message": "teacherId sem perfil docente"},
            )
        return dto_teacher_id
    if can_own_class_groups(user):
        return UUID(user.user_id)
    raise HTTPException(
        status_code=403,
        detail={"code": "FORBIDDEN", "message": "Perfil de professor necessário"},
    )


def _assert_assessment_access(a: Assessment, user: AuthUser, db: Session) -> None:
    if is_staff(user):
        return
    if str(a.teacher_id) == user.user_id:
        return
    if a.class_group_id:
        assert_class_group_access(db, user, a.class_group_id)
        return
    raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "No access"})


def _assert_student_enrolled_in_class(
    db: Session,
    *,
    student_id: UUID,
    class_group_id: UUID,
    assessed_at: date,
) -> None:
    rows = db.scalars(
        select(Enrollment).where(
            Enrollment.student_id == student_id,
            Enrollment.class_group_id == class_group_id,
        )
    ).all()
    for e in rows:
        if e.enrolled_at > assessed_at:
            continue
        if e.ended_at is not None and e.ended_at < assessed_at:
            continue
        return
    raise HTTPException(
        status_code=400,
        detail={
            "code": "VALIDATION_ERROR",
            "message": "Aluno sem matrícula vigente nesta turma na data da avaliação",
        },
    )


@router.post("", status_code=201)
def create_assessment(
    dto: CreateAssessmentIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_student_access(db, user, dto.studentId)
    if dto.classGroupId:
        assert_class_group_access(db, user, dto.classGroupId)
        _assert_student_enrolled_in_class(
            db,
            student_id=dto.studentId,
            class_group_id=dto.classGroupId,
            assessed_at=dto.assessedAt,
        )

    teacher_id = _resolve_teacher_id(dto.teacherId, user, db)

    a = Assessment(
        student_id=dto.studentId,
        teacher_id=teacher_id,
        class_group_id=dto.classGroupId,
        assessed_at=dto.assessedAt,
        score=dto.score,
        rubric_label=dto.rubricLabel,
        comment=dto.comment,
    )
    db.add(a)
    db.commit()
    a = db.scalars(select(Assessment).where(Assessment.id == a.id).options(*_LOAD)).one()
    return {"data": assessment_public(a)}


@router.post("/batch", status_code=201)
def create_assessments_batch(
    dto: CreateAssessmentsBatchIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_class_group_access(db, user, dto.classGroupId)
    teacher_id = _resolve_teacher_id(dto.teacherId, user, db)

    created: list[Assessment] = []
    for item in dto.items:
        assert_student_access(db, user, item.studentId)
        _assert_student_enrolled_in_class(
            db,
            student_id=item.studentId,
            class_group_id=dto.classGroupId,
            assessed_at=dto.assessedAt,
        )
        a = Assessment(
            student_id=item.studentId,
            teacher_id=teacher_id,
            class_group_id=dto.classGroupId,
            assessed_at=dto.assessedAt,
            score=item.score,
            rubric_label=dto.rubricLabel,
            comment=item.comment,
        )
        db.add(a)
        created.append(a)
    db.commit()

    ids = [a.id for a in created]
    rows = db.scalars(
        select(Assessment).where(Assessment.id.in_(ids)).options(*_LOAD).order_by(Assessment.assessed_at.desc())
    ).all()
    data = [assessment_public(a) for a in rows]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.get("")
def list_assessments(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    student_id: UUID | None = Query(default=None, alias="studentId"),
    class_group_id: UUID | None = Query(default=None, alias="classGroupId"),
):
    q = select(Assessment).options(*_LOAD).order_by(Assessment.assessed_at.desc(), Assessment.created_at.desc())
    if class_group_id:
        assert_class_group_access(db, user, class_group_id)
        q = q.where(Assessment.class_group_id == class_group_id)
    if student_id:
        assert_student_access(db, user, student_id)
        q = q.where(Assessment.student_id == student_id)
    if not is_staff(user):
        # Sem turma: só as próprias. Com turma: já validamos acesso à turma.
        if not class_group_id:
            q = q.where(
                or_(
                    Assessment.teacher_id == UUID(user.user_id),
                    Assessment.class_group.has(ClassGroup.teacher_id == UUID(user.user_id)),
                )
            )
    rows = db.scalars(q).all()
    data = [assessment_public(a) for a in rows]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.get("/{assessment_id}")
def get_assessment(
    assessment_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    a = db.scalars(select(Assessment).where(Assessment.id == assessment_id).options(*_LOAD)).first()
    if not a:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Assessment not found"})
    _assert_assessment_access(a, user, db)
    return {"data": assessment_public(a)}


@router.patch("/{assessment_id}")
def update_assessment(
    assessment_id: UUID,
    dto: UpdateAssessmentIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    a = db.get(Assessment, assessment_id)
    if not a:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Assessment not found"})
    _assert_assessment_access(a, user, db)

    if dto.assessedAt is not None:
        a.assessed_at = dto.assessedAt
    if dto.clearScore:
        a.score = None
    elif dto.score is not None:
        a.score = dto.score
    if dto.rubricLabel is not None:
        a.rubric_label = dto.rubricLabel.strip() or None
    if dto.comment is not None:
        a.comment = dto.comment

    db.commit()
    a = db.scalars(select(Assessment).where(Assessment.id == assessment_id).options(*_LOAD)).one()
    return {"data": assessment_public(a)}
