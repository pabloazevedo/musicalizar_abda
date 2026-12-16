"""Helpers de trilha de auditoria (append-only)."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session

from app.models import AuditLog


def write_audit(
    db: Session,
    *,
    actor_user_id: UUID | str,
    action: str,
    entity_type: str,
    entity_id: UUID | str | None = None,
    meta: dict[str, Any] | None = None,
) -> AuditLog:
    row = AuditLog(
        actor_user_id=UUID(str(actor_user_id)),
        action=action,
        entity_type=entity_type,
        entity_id=UUID(str(entity_id)) if entity_id else None,
        meta=meta,
    )
    db.add(row)
    return row
