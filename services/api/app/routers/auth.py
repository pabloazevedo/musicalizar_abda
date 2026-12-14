from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.rbac import role_label_pt
from app.core.security import create_access_token, verify_password
from app.db.session import get_db
from app.models import AuditLog, User
from app.schemas.common import LoginIn

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login")
def login(dto: LoginIn, db: Annotated[Session, Depends(get_db)]):
    user = db.scalar(
        select(User)
        .where(User.email == dto.email.lower().strip())
        .options(joinedload(User.teacher))
    )
    if not user or not user.is_active or not verify_password(user.password_hash, dto.password):
        raise HTTPException(
            status_code=401, detail={"code": "UNAUTHORIZED", "message": "Invalid credentials"}
        )

    is_teacher = user.teacher is not None
    token = create_access_token(
        sub=str(user.id),
        email=user.email,
        role=user.role.value,
        is_teacher=is_teacher,
    )
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="auth.login",
            entity_type="user",
            entity_id=user.id,
        )
    )
    db.commit()
    settings = get_settings()
    return {
        "data": {
            "accessToken": token,
            "expiresIn": settings.jwt_access_ttl_seconds,
            "user": {
                "id": str(user.id),
                "email": user.email,
                "role": user.role.value,
                "roleLabel": role_label_pt(user.role.value),
                "displayName": user.display_name,
                "isTeacher": is_teacher,
            },
        }
    }
