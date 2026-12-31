from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.access import assert_class_group_access
from app.core.br_validators import is_valid_brazilian_mobile_e164
from app.core.deps import get_current_user
from app.core.rbac import AuthUser, is_staff
from app.db.session import get_db
from app.models import AuditLog, Enrollment, EnrollmentStatus, MessageJob, Notice, Student
from app.models.enums import NoticeSegment
from app.schemas.common import CreateNoticeIn
from app.services.serialize import job_public
from app.services.whatsapp import create_skipped_or_pending
from app.services.whatsapp_settings import load_settings

router = APIRouter(prefix="/notices", tags=["notices"])


def _recipients(db: Session, user: AuthUser, dto: CreateNoticeIn) -> list[dict]:
    if dto.segment == NoticeSegment.CLASS_GROUP and dto.classGroupId:
        enrollments = db.scalars(
            select(Enrollment)
            .where(
                Enrollment.class_group_id == dto.classGroupId,
                Enrollment.status == EnrollmentStatus.ACTIVE,
            )
            .options(joinedload(Enrollment.student))
        ).all()
        return [
            {
                "phone": e.student.guardian_phone_e164 or e.student.phone_e164,
                "optIn": e.student.whatsapp_opt_in,
            }
            for e in enrollments
        ]

    if dto.segment == NoticeSegment.MY_STUDENTS:
        if is_staff(user):
            students = db.scalars(
                select(Student).where(Student.archived_at.is_(None), Student.anonymized_at.is_(None))
            ).all()
        else:
            students = db.scalars(
                select(Student).where(
                    Student.enrollments.any(
                        (Enrollment.status == EnrollmentStatus.ACTIVE)
                        & (Enrollment.class_group.has(teacher_id=UUID(user.user_id)))
                    )
                )
            ).all()
        return [
            {"phone": s.guardian_phone_e164 or s.phone_e164, "optIn": s.whatsapp_opt_in}
            for s in students
        ]

    if dto.segment == NoticeSegment.EXPLICIT_PHONES:
        return [{"phone": p, "optIn": True} for p in (dto.phones or [])]

    return []


@router.post("", status_code=201)
def create_notice(
    dto: CreateNoticeIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    if dto.segment == NoticeSegment.CLASS_GROUP:
        if not dto.classGroupId:
            raise HTTPException(
                status_code=400,
                detail={"code": "VALIDATION_ERROR", "message": "classGroupId required"},
            )
        assert_class_group_access(db, user, dto.classGroupId)

    if dto.segment == NoticeSegment.EXPLICIT_PHONES:
        if not is_staff(user):
            raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Staff only"})
        if not all(is_valid_brazilian_mobile_e164(p) for p in dto.phones or []):
            raise HTTPException(
                status_code=400,
                detail={"code": "VALIDATION_ERROR", "message": "Telefone inválido em phones"},
            )

    notice = Notice(
        created_by_user_id=UUID(user.user_id),
        title=dto.title,
        body=dto.body,
        segment=dto.segment,
        class_group_id=dto.classGroupId,
        scheduled_at=dto.scheduledAt,
    )
    db.add(notice)
    db.flush()

    recipients = _recipients(db, user, dto)
    jobs = []
    for r in recipients:
        jobs.append(
            create_skipped_or_pending(
                db,
                notice_id=notice.id,
                to_phone_e164=r["phone"],
                text=f"{dto.title}\n\n{dto.body}",
                skip=not r["optIn"],
            )
        )

    db.add(
        AuditLog(
            actor_user_id=UUID(user.user_id),
            action="notice.create",
            entity_type="notice",
            entity_id=notice.id,
            meta={"jobs": len(jobs)},
        )
    )
    db.commit()
    return {
        "data": {
            "id": str(notice.id),
            "title": notice.title,
            "body": notice.body,
            "segment": notice.segment.value,
            "classGroupId": str(notice.class_group_id) if notice.class_group_id else None,
            "jobsCreated": len(jobs),
        }
    }


@router.get("/channel")
def notice_channel(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[AuthUser, Depends(get_current_user)],
):
    """Estado do envio visível a quem escreve avisos, sem dados da configuração."""
    cfg = load_settings(db)
    return {"data": {"mode": cfg.provider, "paused": not (cfg.sending_enabled and cfg.can_send())}}


@router.get("/{notice_id}/jobs")
def notice_jobs(
    notice_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    notice = db.get(Notice, notice_id)
    if not notice:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Notice not found"})
    if not is_staff(user) and str(notice.created_by_user_id) != user.user_id:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Notice not found"})
    data = [job_public(j) for j in db.scalars(select(MessageJob).where(MessageJob.notice_id == notice_id)).all()]
    return {"data": data}
