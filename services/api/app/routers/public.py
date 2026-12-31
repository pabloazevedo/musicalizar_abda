"""Transparência ativa (Onda 3.7): agregados públicos, sem login e sem dado pessoal."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.indicators import LOCAL_TZ, build_public_transparency, build_transparency_pdf

router = APIRouter(prefix="/public", tags=["public"])


@router.get("/transparency")
def public_transparency(
    db: Annotated[Session, Depends(get_db)],
    year: int | None = Query(default=None, ge=2000, le=2100),
    format: Literal["json", "pdf"] = Query(default="json"),
):
    today = datetime.now(LOCAL_TZ).date()
    target = year or today.year
    if target > today.year:
        raise HTTPException(
            status_code=400, detail={"code": "VALIDATION_ERROR", "message": "Ano futuro"}
        )
    payload = build_public_transparency(db, year=target, today=today)
    if format == "json":
        return {"data": payload}
    pdf, digest, filename = build_transparency_pdf(payload)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "X-Document-SHA256": digest},
    )
