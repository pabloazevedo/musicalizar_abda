import os
from pathlib import Path


def uploads_root() -> Path:
    root = Path(os.environ.get("UPLOADS_DIR", "/app/uploads"))
    root.mkdir(parents=True, exist_ok=True)
    return root
