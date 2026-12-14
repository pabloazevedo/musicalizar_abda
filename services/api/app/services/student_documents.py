"""Persistência de documentos assinados do aluno (local ou S3)."""

from __future__ import annotations

import re
import uuid
from pathlib import Path

import boto3
from fastapi import UploadFile

from app.core.settings import (
    aws_region,
    s3_uploads_bucket,
    storage_backend,
    uploads_root,
)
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


def _s3_client():
    return boto3.client("s3", region_name=aws_region())


def write_bytes(relative: str, data: bytes) -> None:
    backend = storage_backend()
    if backend == "s3":
        bucket = s3_uploads_bucket()
        if not bucket:
            raise StudentDocumentError("S3_UPLOADS_BUCKET não configurado")
        _s3_client().put_object(Bucket=bucket, Key=relative, Body=data)
        return
    path = absolute_path(relative)
    path.write_bytes(data)


def delete_if_exists(relative: str | None) -> None:
    if not relative:
        return
    backend = storage_backend()
    if backend == "s3":
        bucket = s3_uploads_bucket()
        if not bucket:
            return
        try:
            _s3_client().delete_object(Bucket=bucket, Key=relative)
        except Exception:  # noqa: BLE001 — best-effort cleanup
            return
        return
    path = uploads_root() / relative
    if path.is_file():
        path.unlink()


def object_exists(relative: str) -> bool:
    backend = storage_backend()
    if backend == "s3":
        bucket = s3_uploads_bucket()
        if not bucket:
            return False
        try:
            _s3_client().head_object(Bucket=bucket, Key=relative)
            return True
        except Exception:  # noqa: BLE001
            return False
    return (uploads_root() / relative).is_file()


def open_bytes(relative: str) -> bytes:
    backend = storage_backend()
    if backend == "s3":
        bucket = s3_uploads_bucket()
        if not bucket:
            raise FileNotFoundError("S3_UPLOADS_BUCKET não configurado")
        obj = _s3_client().get_object(Bucket=bucket, Key=relative)
        return obj["Body"].read()
    path = uploads_root() / relative
    if not path.is_file():
        raise FileNotFoundError(relative)
    return path.read_bytes()
