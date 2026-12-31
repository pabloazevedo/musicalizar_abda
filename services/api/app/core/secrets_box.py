"""Criptografia de credenciais de integração guardadas no banco."""

from __future__ import annotations

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import get_settings


class SecretUnreadableError(Exception):
    pass


def _fernet() -> Fernet:
    settings = get_settings()
    material = settings.settings_encryption_key or settings.jwt_access_secret
    digest = hashlib.sha256(f"musicalizar-settings:{material}".encode()).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def decrypt_secret(value: str) -> str:
    try:
        return _fernet().decrypt(value.encode()).decode()
    except InvalidToken as exc:
        raise SecretUnreadableError("Credencial ilegível: a chave do servidor mudou") from exc
