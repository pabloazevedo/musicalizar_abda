from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.rbac import AuthUser, Role, can_manage_teachers, can_manage_users
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models import User

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    db: Annotated[Session, Depends(get_db)],
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> AuthUser:
    if not creds:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "Missing token"})
    try:
        payload = decode_access_token(creds.credentials)
        user_id = payload["sub"]
    except Exception as exc:
        raise HTTPException(
            status_code=401, detail={"code": "UNAUTHORIZED", "message": "Invalid token"}
        ) from exc

    user = db.scalar(
        select(User).where(User.id == UUID(user_id)).options(joinedload(User.teacher))
    )
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "Invalid credentials"})

    return AuthUser(
        user_id=str(user.id),
        email=user.email,
        display_name=user.display_name,
        role=Role(user.role.value),
        is_teacher=user.teacher is not None,
    )


def require_staff(user: Annotated[AuthUser, Depends(get_current_user)]) -> AuthUser:
    if not can_manage_teachers(user):
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Staff only"})
    return user


def require_analyst(user: Annotated[AuthUser, Depends(get_current_user)]) -> AuthUser:
    if not can_manage_users(user):
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Somente Analista de Sistemas gerencia usuários"},
        )
    return user
