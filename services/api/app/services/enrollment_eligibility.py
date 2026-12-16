"""Regras de elegibilidade de presença por data da aula."""

from __future__ import annotations

from datetime import date
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import Enrollment


def enrollment_valid_on_date(enrollment: Enrollment, session_date: date) -> bool:
    """True se a matrícula cobria a data da aula (independente do status atual)."""
    if enrollment.enrolled_at > session_date:
        return False
    if enrollment.ended_at is not None and enrollment.ended_at < session_date:
        return False
    return True


def student_ids_enrolled_on_date(
    db: Session, class_group_id: UUID, session_date: date
) -> set[str]:
    rows = db.scalars(
        select(Enrollment).where(Enrollment.class_group_id == class_group_id)
    ).all()
    return {str(e.student_id) for e in rows if enrollment_valid_on_date(e, session_date)}


def enrollments_covering_date(
    db: Session, class_group_id: UUID, session_date: date
) -> list[Enrollment]:
    q = select(Enrollment).where(
        Enrollment.class_group_id == class_group_id,
        Enrollment.enrolled_at <= session_date,
        or_(Enrollment.ended_at.is_(None), Enrollment.ended_at >= session_date),
    )
    return list(db.scalars(q).all())
