import os
from pathlib import Path


def uploads_root() -> Path:
    root = Path(os.environ.get("UPLOADS_DIR", "/app/uploads"))
    root.mkdir(parents=True, exist_ok=True)
    return root


def storage_backend() -> str:
    value = (os.environ.get("STORAGE_BACKEND") or "local").strip().lower()
    if value not in {"local", "s3"}:
        return "local"
    return value


def s3_uploads_bucket() -> str:
    return (os.environ.get("S3_UPLOADS_BUCKET") or "").strip()


def pdf_signing_p12_path() -> str:
    return (os.environ.get("PDF_SIGNING_P12_PATH") or "").strip()


def pdf_signing_p12_b64() -> str:
    return (os.environ.get("PDF_SIGNING_P12_B64") or "").strip()


def pdf_signing_p12_password() -> str:
    return os.environ.get("PDF_SIGNING_P12_PASSWORD") or ""


def retention_years() -> int:
    try:
        return max(1, int(os.environ.get("RETENTION_YEARS", "10")))
    except ValueError:
        return 10


def aws_region() -> str:
    return (os.environ.get("AWS_REGION") or os.environ.get("AWS_DEFAULT_REGION") or "sa-east-1").strip()
