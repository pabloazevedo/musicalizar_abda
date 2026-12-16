"""Endpoints de prestação de contas contínua (Onda 1)."""

from __future__ import annotations

from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.access import assert_class_group_access
from app.core.deps import get_current_user
from app.core.rbac import AuthUser, is_staff
from app.db.session import get_db
from app.models import ClassGroup
from app.services.accountability_reports import (
    build_attendance_csv,
    build_attendance_sheet_pdf,
    build_class_diary_pdf,
    build_served_public,
    build_served_public_pdf,
    served_public_csv,
)
from app.services.audit import write_audit

router = APIRouter(prefix="/accountability", tags=["accountability"])


def _accessible_class_ids(db: Session, user: AuthUser) -> set[UUID] | None:
    if is_staff(user):
        return None
    rows = db.scalars(
        select(ClassGroup.id).where(ClassGroup.teacher_id == UUID(user.user_id))
    ).all()
    return set(rows)


@router.get("/attendance.csv")
def export_attendance_csv(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    class_group_id: UUID | None = Query(default=None, alias="classGroupId"),
):
    if from_date > to_date:
        raise HTTPException(
            status_code=400, detail={"code": "VALIDATION_ERROR", "message": "from > to"}
        )
    if class_group_id:
        assert_class_group_access(db, user, class_group_id)
    accessible = _accessible_class_ids(db, user)
    content, filename = build_attendance_csv(
        db,
        class_group_id=class_group_id,
        from_date=from_date,
        to_date=to_date,
        accessible_class_ids=accessible,
    )
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="accountability.attendance_csv",
        entity_type="report",
        meta={"from": from_date.isoformat(), "to": to_date.isoformat(), "classGroupId": str(class_group_id) if class_group_id else None, "filename": filename},
    )
    db.commit()
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/attendance-sheet.pdf")
def export_attendance_sheet_pdf(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    class_group_id: UUID = Query(alias="classGroupId"),
    year: int = Query(ge=2000, le=2100),
    month: int = Query(ge=1, le=12),
):
    cg = assert_class_group_access(db, user, class_group_id)
    pdf, digest, filename = build_attendance_sheet_pdf(
        db, class_group=cg, year=year, month=month, issuer_name=user.display_name
    )
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="accountability.attendance_sheet_pdf",
        entity_type="class_group",
        entity_id=cg.id,
        meta={"year": year, "month": month, "filename": filename, "sha256": digest},
    )
    db.commit()
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "X-Document-SHA256": digest},
    )


@router.get("/class-diary.pdf")
def export_class_diary_pdf(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    class_group_id: UUID = Query(alias="classGroupId"),
    year: int = Query(ge=2000, le=2100),
    month: int = Query(ge=1, le=12),
):
    cg = assert_class_group_access(db, user, class_group_id)
    pdf, digest, filename = build_class_diary_pdf(
        db, class_group=cg, year=year, month=month, issuer_name=user.display_name
    )
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="accountability.class_diary_pdf",
        entity_type="class_group",
        entity_id=cg.id,
        meta={"year": year, "month": month, "filename": filename, "sha256": digest},
    )
    db.commit()
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "X-Document-SHA256": digest},
    )


@router.get("/served-public")
def served_public_report(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    format: Literal["json", "csv", "pdf"] = Query(default="json"),
):
    if from_date > to_date:
        raise HTTPException(
            status_code=400, detail={"code": "VALIDATION_ERROR", "message": "from > to"}
        )
    accessible = _accessible_class_ids(db, user)
    payload = build_served_public(
        db, from_date=from_date, to_date=to_date, accessible_class_ids=accessible
    )
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="accountability.served_public",
        entity_type="report",
        meta={
            "from": from_date.isoformat(),
            "to": to_date.isoformat(),
            "format": format,
            "uniqueBeneficiaries": payload["uniqueBeneficiaries"],
        },
    )
    db.commit()

    if format == "json":
        return {"data": payload}
    if format == "csv":
        csv_body = served_public_csv(payload)
        filename = f"publico_atendido_{from_date.isoformat()}_{to_date.isoformat()}.csv"
        return Response(
            content=csv_body,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    pdf, digest, filename = build_served_public_pdf(payload, issuer_name=user.display_name)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Document-SHA256": digest,
        },
    )
