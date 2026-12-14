"""Persistência de documentos assinados do aluno (ficha / prontuário)."""

from __future__ import annotations

import re
import uuid
from pathlib import Path

from fastapi import UploadFile

from app.core.settings import uploads_root
from app.models.enums import StudentDocumentKind

ALLOWED_CONTENT_TYPES = frozenset(
    {
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp",
    }
)
MAX_BYTES = 12 * 1024 * 1024  # 12 MB

KIND_LABEL_PT = {
    StudentDocumentKind.REGISTRATION_FORM: "Ficha de Cadastro Instituto ABDA",
    StudentDocumentKind.SOCIAL_RECORD: "Prontuário de identificação e acompanhamento social",
}


class StudentDocumentError(ValueError):
    pass


def kind_label(kind: StudentDocumentKind) -> str:
    return KIND_LABEL_PT[kind]


def _safe_filename(name: str) -> str:
    base = Path(name or "documento").name
    cleaned = re.sub(r"[^\w.\-()+ ]+", "_", base, flags=re.UNICODE).strip(" ._")
    return (cleaned or "documento")[:180]


async def read_upload(file: UploadFile, *, max_bytes: int = MAX_BYTES) -> tuple[bytes, str, str]:
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise StudentDocumentError(
            "Formato inválido. Envie PDF ou imagem (JPEG, PNG, WEBP) do documento assinado."
        )
    data = await file.read()
    if not data:
        raise StudentDocumentError("Arquivo vazio")
    if len(data) > max_bytes:
        raise StudentDocumentError("Arquivo muito grande (máx. 12 MB)")
    original = _safe_filename(file.filename or "documento.pdf")
    return data, original, content_type


def relative_storage_path(student_id: uuid.UUID, kind: StudentDocumentKind, original: str) -> str:
    ext = Path(original).suffix.lower() or ".bin"
    return f"students/{student_id}/{kind.value.lower()}{ext}"


def absolute_path(relative: str) -> Path:
    path = uploads_root() / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def write_bytes(relative: str, data: bytes) -> Path:
    path = absolute_path(relative)
    path.write_bytes(data)
    return path


def delete_if_exists(relative: str | None) -> None:
    if not relative:
        return
    path = uploads_root() / relative
    if path.is_file():
        path.unlink()
