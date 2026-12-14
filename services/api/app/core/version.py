"""Versão SemVer do produto (fonte: arquivo VERSION na raiz do monorepo)."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path


def _safe_parent(path: Path, index: int) -> Path | None:
    try:
        return path.parents[index]
    except IndexError:
        return None


def _candidates() -> list[Path]:
    here = Path(__file__).resolve()
    paths: list[Path] = []
    env_file = os.environ.get("APP_VERSION_FILE")
    if env_file:
        paths.append(Path(env_file))
    paths.append(Path("/app/VERSION"))
    for idx in (4, 3, 2):
        parent = _safe_parent(here, idx)
        if parent is not None:
            paths.append(parent / "VERSION")
    paths.append(Path.cwd() / "VERSION")
    return paths


@lru_cache
def get_version() -> str:
    env = os.environ.get("APP_VERSION", "").strip()
    if env:
        return env
    for path in _candidates():
        try:
            if path.is_file():
                return path.read_text(encoding="utf-8").strip()
        except OSError:
            continue
    return "0.0.0-dev"


def version_payload() -> dict[str, str]:
    return {
        "name": "musicalizar-abda",
        "version": get_version(),
        "api": "v1",
    }
