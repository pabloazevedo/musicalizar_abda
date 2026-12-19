"""Endpoints de prestação de contas contínua (Ondas 1 e 3)."""

from __future__ import annotations

from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.access import assert_class_group_access
from app.core.deps import get_current_user
from app.core.rbac import AuthUser, Role, is_staff
from app.core.settings import retention_years
from app.db.session import get_db
from app.models import ClassGroup, Student
from app.services.accountability_reports import (
    build_attendance_csv,
    build_attendance_sheet_pdf,
    build_class_diary_pdf,
    build_served_public,
    build_served_public_pdf,
    served_public_csv,
    sha256_hex,
)
from app.services.audit import write_audit
from app.services.delivery_package import (
    MAX_PACKAGE_DAYS,
    build_delivery_package,
    build_execution_report_docx,
)
from app.services.indicators import (
    build_indicators,
    build_indicators_pdf,
    build_territory,
    territory_csv,
)
from app.services.pdf_signing import (
    SigningNotConfiguredError,
    sign_pdf,
    signer_subject,
    signing_configured,
)
from app.services.retention import (
    anonymize_student,
    build_retention_report,
    eligible_student_ids,
    retention_csv,
)

router = APIRouter(prefix="/accountability", tags=["accountability"])

DOCX_MEDIA = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def _validate_range(from_date: date, to_date: date, max_days: int | None = None) -> None:
    if from_date > to_date:
        raise HTTPException(
            status_code=400, detail={"code": "VALIDATION_ERROR", "message": "from > to"}
        )
    if max_days and (to_date - from_date).days > max_days:
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": f"Período máximo de {max_days} dias"},
        )


def _require_staff(user: AuthUser) -> None:
    if not is_staff(user):
        raise HTTPException(
            status_code=403, detail={"code": "FORBIDDEN", "message": "Somente coordenação/analista"}
        )


def _sign_or_409(pdf: bytes, reason: str) -> bytes:
    try:
        return sign_pdf(pdf, reason=reason)
    except SigningNotConfiguredError as exc:
        raise HTTPException(
            status_code=409, detail={"code": "SIGNING_NOT_CONFIGURED", "message": str(exc)}
        ) from exc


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
    signed: bool = Query(default=False),
):
    cg = assert_class_group_access(db, user, class_group_id)
    pdf, digest, filename = build_attendance_sheet_pdf(
        db, class_group=cg, year=year, month=month, issuer_name=user.display_name
    )
    if signed:
        pdf = _sign_or_409(pdf, "Lista de presença — prestação de contas")
        digest = sha256_hex(pdf)
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="accountability.attendance_sheet_pdf",
        entity_type="class_group",
        entity_id=cg.id,
        meta={"year": year, "month": month, "filename": filename, "sha256": digest, "signed": signed},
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
    signed: bool = Query(default=False),
):
    cg = assert_class_group_access(db, user, class_group_id)
    pdf, digest, filename = build_class_diary_pdf(
        db, class_group=cg, year=year, month=month, issuer_name=user.display_name
    )
    if signed:
        pdf = _sign_or_409(pdf, "Diário de classe — prestação de contas")
        digest = sha256_hex(pdf)
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="accountability.class_diary_pdf",
        entity_type="class_group",
        entity_id=cg.id,
        meta={"year": year, "month": month, "filename": filename, "sha256": digest, "signed": signed},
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


@router.get("/signing-status")
def signing_status(user: Annotated[AuthUser, Depends(get_current_user)]):
    configured = signing_configured()
    return {
        "data": {
            "configured": configured,
            "standard": "PAdES",
            "subject": signer_subject() if configured else None,
        }
    }


@router.get("/indicators")
def indicators_report(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    class_group_id: UUID | None = Query(default=None, alias="classGroupId"),
    threshold: int = Query(default=75, ge=1, le=100),
    format: Literal["json", "pdf"] = Query(default="json"),
):
    _validate_range(from_date, to_date)
    if class_group_id:
        assert_class_group_access(db, user, class_group_id)
    payload = build_indicators(
        db,
        from_date=from_date,
        to_date=to_date,
        accessible_class_ids=_accessible_class_ids(db, user),
        class_group_id=class_group_id,
        threshold=threshold,
    )
    if format == "json":
        return {"data": payload}
    pdf, digest, filename = build_indicators_pdf(payload, user.display_name)
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="accountability.indicators_pdf",
        entity_type="report",
        meta={"from": from_date.isoformat(), "to": to_date.isoformat(), "sha256": digest},
    )
    db.commit()
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "X-Document-SHA256": digest},
    )


@router.get("/territory")
def territory_report(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    format: Literal["json", "csv"] = Query(default="json"),
):
    _validate_range(from_date, to_date)
    payload = build_territory(
        db, from_date=from_date, to_date=to_date, accessible_class_ids=_accessible_class_ids(db, user)
    )
    if format == "json":
        return {"data": payload}
    filename = f"territorio_{from_date.isoformat()}_{to_date.isoformat()}.csv"
    return Response(
        content=territory_csv(payload),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/execution-report.docx")
def execution_report_docx(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    class_group_id: UUID | None = Query(default=None, alias="classGroupId"),
):
    _validate_range(from_date, to_date)
    if class_group_id:
        assert_class_group_access(db, user, class_group_id)
    accessible = _accessible_class_ids(db, user)
    indicators = build_indicators(
        db,
        from_date=from_date,
        to_date=to_date,
        accessible_class_ids=accessible,
        class_group_id=class_group_id,
    )
    territory = build_territory(db, from_date=from_date, to_date=to_date, accessible_class_ids=accessible)
    content, filename = build_execution_report_docx(indicators, territory, issuer_name=user.display_name)
    digest = sha256_hex(content)
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="accountability.execution_report_docx",
        entity_type="report",
        meta={"from": from_date.isoformat(), "to": to_date.isoformat(), "sha256": digest},
    )
    db.commit()
    return Response(
        content=content,
        media_type=DOCX_MEDIA,
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "X-Document-SHA256": digest},
    )


@router.get("/package.zip")
def delivery_package(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    class_group_id: UUID | None = Query(default=None, alias="classGroupId"),
):
    _validate_range(from_date, to_date, MAX_PACKAGE_DAYS)
    if class_group_id:
        assert_class_group_access(db, user, class_group_id)
    content, manifest, filename = build_delivery_package(
        db,
        from_date=from_date,
        to_date=to_date,
        accessible_class_ids=_accessible_class_ids(db, user),
        class_group_id=class_group_id,
        issuer_name=user.display_name,
        issuer_email=user.email,
    )
    write_audit(
        db,
        actor_user_id=user.user_id,
        action="accountability.delivery_package",
        entity_type="report",
        meta={
            "from": from_date.isoformat(),
            "to": to_date.isoformat(),
            "classGroupId": str(class_group_id) if class_group_id else None,
            "files": len(manifest["files"]),
            "manifestSha256": manifest["manifestSha256"],
            "pdfSigned": manifest["pdfSigned"],
        },
    )
    db.commit()
    return Response(
        content=content,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Manifest-SHA256": manifest["manifestSha256"],
        },
    )


@router.get("/retention")
def retention_report(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    format: Literal["json", "csv"] = Query(default="json"),
):
    _require_staff(user)
    payload = build_retention_report(db, years=retention_years())
    if format == "json":
        return {"data": payload}
    return Response(
        content=retention_csv(payload),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="retencao_{payload["today"]}.csv"'},
    )


class AnonymizeIn(BaseModel):
    studentIds: list[UUID] = Field(min_length=1, max_length=500)
    dryRun: bool = True


@router.post("/retention/anonymize")
def retention_anonymize(
    dto: AnonymizeIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    if user.role != Role.COORDINATOR:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Somente a coordenação pode anonimizar"},
        )
    eligible = eligible_student_ids(db, years=retention_years())
    requested = set(dto.studentIds)
    blocked = sorted(str(sid) for sid in requested - eligible)
    if blocked:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "NOT_ELIGIBLE",
                "message": "Há alunos fora do prazo de anonimização ou com matrícula aberta",
                "studentIds": blocked,
            },
        )
    if dto.dryRun:
        return {"data": {"dryRun": True, "eligible": len(requested), "anonymized": 0}}

    documents = 0
    for student in db.scalars(select(Student).where(Student.id.in_(requested))).all():
        documents += anonymize_student(db, student)
        write_audit(
            db,
            actor_user_id=user.user_id,
            action="student.anonymize",
            entity_type="student",
            entity_id=student.id,
            meta={"retentionYears": retention_years()},
        )
    db.commit()
    return {
        "data": {"dryRun": False, "eligible": len(requested), "anonymized": len(requested), "documentsRemoved": documents}
    }
