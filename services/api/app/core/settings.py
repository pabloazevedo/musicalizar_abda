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


def aws_region() -> str:
    return (os.environ.get("AWS_REGION") or os.environ.get("AWS_DEFAULT_REGION") or "sa-east-1").strip()
