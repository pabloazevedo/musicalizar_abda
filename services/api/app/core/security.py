from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import argon2
import jwt

from app.core.config import get_settings

_ph = argon2.PasswordHasher()


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _ph.verify(password_hash, password)
    except argon2.exceptions.VerifyMismatchError:
        return False


def create_access_token(*, sub: str, email: str, role: str, is_teacher: bool) -> str:
    settings = get_settings()
    payload = {
        "sub": sub,
        "email": email,
        "role": role,
        "isTeacher": is_teacher,
        "exp": datetime.now(UTC) + timedelta(seconds=settings.jwt_access_ttl_seconds),
    }
    return jwt.encode(payload, settings.jwt_access_secret, algorithm="HS256")


def decode_access_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    return jwt.decode(token, settings.jwt_access_secret, algorithms=["HS256"])


def as_uuid(value: str | UUID) -> UUID:
    return value if isinstance(value, UUID) else UUID(str(value))
