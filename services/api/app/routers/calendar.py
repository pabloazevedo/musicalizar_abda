"""Calendário Osasco/SP + pausas por serviço/turma (sem recesso geral da ONG)."""

from __future__ import annotations

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.access import assert_class_group_access
from app.core.deps import get_current_user
from app.core.rbac import AuthUser, is_staff
from app.db.session import get_db
from app.models import CalendarBreak, ClassGroup
from app.models.enums import CalendarBreakKind
from app.services.academic_calendar import classify_day, classify_range, day_info_public
from app.services.audit import write_audit
from app.services.calendar_breaks import load_recess_intervals

router = APIRouter(prefix="/calendar", tags=["calendar"])

BREAK_KIND_PT = {
    CalendarBreakKind.SERVICE_PAUSE: "Pausa de serviço",
    CalendarBreakKind.ACTIVITY_SUSPENSION: "Suspensão de atividades",
    CalendarBreakKind.OTHER: "Outra pausa",
}


class CalendarBreakIn(BaseModel):
    kind: CalendarBreakKind = CalendarBreakKind.SERVICE_PAUSE
    name: str = Field(min_length=1, max_length=200)
    startDate: date
    endDate: date
    classGroupId: UUID | None = None
    notes: str | None = None

    @model_validator(mode="after")
    def _dates(self) -> CalendarBreakIn:
        if self.startDate > self.endDate:
            raise ValueError("startDate must be <= endDate")
        # pausa típica ~15 dias — avisa via validação soft? não bloquear
        return self


def _break_public(row: CalendarBreak) -> dict:
    return {
        "id": str(row.id),
        "kind": row.kind.value,
        "kindLabel": BREAK_KIND_PT.get(row.kind, row.kind.value),
        "name": row.name,
        "startDate": row.start_date.isoformat(),
        "endDate": row.end_date.isoformat(),
        "classGroupId": str(row.class_group_id) if row.class_group_id else None,
        "notes": row.notes,
        "createdByUserId": str(row.created_by_user_id),
        "createdAt": row.created_at.isoformat() if row.created_at else None,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


@router.get("/day")
def get_day(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    day: date = Query(alias="date"),
    class_group_id: UUID | None = Query(default=None, alias="classGroupId"),
):
    if class_group_id:
        assert_class_group_access(db, user, class_group_id)
    recesses = load_recess_intervals(db, day, day, class_group_id=class_group_id)
    info = classify_day(day, recesses=recesses)
    return {"data": day_info_public(info)}


@router.get("/range")
def get_range(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    class_group_id: UUID | None = Query(default=None, alias="classGroupId"),
    only_non_school: bool = Query(default=False, alias="onlyNonSchool"),
):
    if from_date > to_date:
        raise HTTPException(
            status_code=400, detail={"code": "VALIDATION_ERROR", "message": "from > to"}
        )
    if (to_date - from_date).days > 366:
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": "Intervalo máximo de 366 dias"},
        )
    if class_group_id:
        assert_class_group_access(db, user, class_group_id)
    recesses = load_recess_intervals(db, from_date, to_date, class_group_id=class_group_id)
    all_days = classify_range(from_date, to_date, recesses=recesses)
    days = [d for d in all_days if not d.is_school_day] if only_non_school else all_days
    return {
        "data": {
            "from": from_date.isoformat(),
            "to": to_date.isoformat(),
            "location": "Osasco/SP",
            "classGroupId": str(class_group_id) if class_group_id else None,
            "note": (
                "Não há recesso geral da ONG. Pausas (~15 dias) são por serviço/turma "
                "e aparecem nas listas de presença desse serviço."
            ),
            "totals": {
                "days": len(all_days),
                "businessDays": sum(1 for d in all_days if d.is_business_day),
                "schoolDays": sum(1 for d in all_days if d.is_school_day),
                "nonSchoolDays": sum(1 for d in all_days if not d.is_school_day),
                "weekends": sum(1 for d in all_days if d.is_weekend),
                "holidays": sum(1 for d in all_days if d.is_holiday),
                "servicePauseDays": sum(1 for d in all_days if d.is_recess),
            },
            "days": [day_info_public(d) for d in days],
        }
    }


@router.get("/breaks")
def list_breaks(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    class_group_id: UUID | None = Query(default=None, alias="classGroupId"),
):
    q = select(CalendarBreak).order_by(CalendarBreak.start_date.desc())
    if from_date and to_date:
        q = q.where(
            CalendarBreak.start_date <= to_date,
            CalendarBreak.end_date >= from_date,
        )
    elif from_date:
        q = q.where(CalendarBreak.end_date >= from_date)
    elif to_date:
        q = q.where(CalendarBreak.start_date <= to_date)
    if class_group_id is not None:
        assert_class_group_access(db, user, class_group_id)
        q = q.where(
            or_(
                CalendarBreak.class_group_id == class_group_id,
                CalendarBreak.class_group_id.is_(None),
            )
        )
    elif not is_staff(user):
        # professor: só pausas das turmas dele + globais
        own = list(
            db.scalars(
                select(ClassGroup.id).where(ClassGroup.teacher_id == UUID(user.user_id))
            ).all()
        )
        if own:
            q = q.where(
                or_(
                    CalendarBreak.class_group_id.in_(own),
                    CalendarBreak.class_group_id.is_(None),
                )
            )
        else:
            q = q.where(CalendarBreak.class_group_id.is_(None))
    rows = db.scalars(q).all()
    return {"data": [_break_public(r) for r in rows]}


@router.post("/breaks", status_code=201)
def create_break(
    dto: CalendarBreakIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    if not is_staff(user):
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Apenas coordenação/analista"},
        )
    if dto.classGroupId:
        assert_class_group_access(db, user, dto.classGroupId)
    row = CalendarBreak(
        kind=dto.kind,
        name=dto.name.strip(),
        start_date=dto.startDate,
        end_date=dto.endDate,
        class_group_id=dto.classGroupId,
        notes=dto.notes.strip() if dto.notes else None,
        created_by_user_id=UUID(user.user_id),
    )
    db.add(row)
    db.flush()
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="calendar_break.create",
        entity_type="calendar_break",
        entity_id=row.id,
        meta={"after": _break_public(row)},
    )
    db.commit()
    db.refresh(row)
    return {"data": _break_public(row)}


@router.patch("/breaks/{break_id}")
def update_break(
    break_id: UUID,
    dto: CalendarBreakIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    if not is_staff(user):
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Apenas coordenação/analista"},
        )
    row = db.get(CalendarBreak, break_id)
    if not row:
        raise HTTPException(
            status_code=404, detail={"code": "NOT_FOUND", "message": "Pausa não encontrada"}
        )
    if dto.classGroupId:
        assert_class_group_access(db, user, dto.classGroupId)
    before = _break_public(row)
    row.kind = dto.kind
    row.name = dto.name.strip()
    row.start_date = dto.startDate
    row.end_date = dto.endDate
    row.class_group_id = dto.classGroupId
    row.notes = dto.notes.strip() if dto.notes else None
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="calendar_break.update",
        entity_type="calendar_break",
        entity_id=row.id,
        meta={"before": before, "after": _break_public(row)},
    )
    db.commit()
    db.refresh(row)
    return {"data": _break_public(row)}


@router.delete("/breaks/{break_id}", status_code=204)
def delete_break(
    break_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    if not is_staff(user):
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Apenas coordenação/analista"},
        )
    row = db.get(CalendarBreak, break_id)
    if not row:
        raise HTTPException(
            status_code=404, detail={"code": "NOT_FOUND", "message": "Pausa não encontrada"}
        )
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="calendar_break.delete",
        entity_type="calendar_break",
        entity_id=row.id,
        meta={"before": _break_public(row)},
    )
    db.delete(row)
    db.commit()
    return None
