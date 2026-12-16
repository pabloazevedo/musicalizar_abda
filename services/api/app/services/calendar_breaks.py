"""Pausas por serviço/turma (ONG — sem recesso geral)."""

from __future__ import annotations

from datetime import date
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import CalendarBreak
from app.services.academic_calendar import RecessInterval


def load_recess_intervals(
    db: Session,
    from_date: date,
    to_date: date,
    *,
    class_group_id: UUID | None = None,
) -> list[RecessInterval]:
    """Carrega pausas no período.

    Se `class_group_id` for informado: pausas daquela turma + pausas globais (sem turma).
    Se omitido: todas as pausas do período (visão geral).
    """
    q = select(CalendarBreak).where(
        CalendarBreak.start_date <= to_date,
        CalendarBreak.end_date >= from_date,
    )
    if class_group_id is not None:
        q = q.where(
            or_(
                CalendarBreak.class_group_id == class_group_id,
                CalendarBreak.class_group_id.is_(None),
            )
        )
    rows = db.scalars(q).all()
    return [
        RecessInterval(
            start_date=r.start_date,
            end_date=r.end_date,
            name=r.name,
            kind=r.kind.value,
        )
        for r in rows
    ]
