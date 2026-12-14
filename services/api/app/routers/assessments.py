from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.access import assert_class_group_access, assert_student_access
from app.core.deps import get_current_user
from app.core.rbac import AuthUser, can_own_class_groups, is_staff
from app.db.session import get_db
from app.models import Assessment, Teacher
from app.schemas.common import CreateAssessmentIn
from app.services.serialize import assessment_public

router = APIRouter(prefix="/assessments", tags=["assessments"])


@router.post("", status_code=201)
def create_assessment(
    dto: CreateAssessmentIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_student_access(db, user, dto.studentId)
    if dto.classGroupId:
        assert_class_group_access(db, user, dto.classGroupId)

    teacher_id = dto.teacherId
    if teacher_id:
        if not is_staff(user) and str(teacher_id) != user.user_id:
            raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Cannot assign other teacher"})
        if not db.get(Teacher, teacher_id):
            raise HTTPException(
                status_code=403,
                detail={"code": "FORBIDDEN", "message": "teacherId sem perfil docente"},
            )
    elif can_own_class_groups(user):
        teacher_id = UUID(user.user_id)
    else:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Perfil de professor necessário"},
        )

    a = Assessment(
        student_id=dto.studentId,
        teacher_id=teacher_id,  # type: ignore[arg-type]
        class_group_id=dto.classGroupId,
        assessed_at=dto.assessedAt,
        score=dto.score,
        rubric_label=dto.rubricLabel,
        comment=dto.comment,
    )
    db.add(a)
    db.commit()
    db.refresh(a)
    return {"data": assessment_public(a)}


@router.get("")
def list_assessments(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    student_id: UUID | None = Query(default=None, alias="studentId"),
):
    q = select(Assessment).order_by(Assessment.assessed_at.desc())
    if student_id:
        assert_student_access(db, user, student_id)
        q = q.where(Assessment.student_id == student_id)
    elif not is_staff(user):
        q = q.where(Assessment.teacher_id == UUID(user.user_id))
    rows = db.scalars(q).all()
    data = [assessment_public(a) for a in rows]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.get("/{assessment_id}")
def get_assessment(
    assessment_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    a = db.get(Assessment, assessment_id)
    if not a:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Assessment not found"})
    if not is_staff(user) and str(a.teacher_id) != user.user_id:
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "No access"})
    return {"data": assessment_public(a)}
