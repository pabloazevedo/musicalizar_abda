"""Território normalizado: bairro digitado → bairro canônico → CRAS (Onda 3.5)."""

from __future__ import annotations

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "territorios.json"
NOT_INFORMED = "Não informado"
NOT_MAPPED = "Não mapeado"

ABBREVIATIONS = {
    "jd": "jardim",
    "jdm": "jardim",
    "vl": "vila",
    "pq": "parque",
    "res": "residencial",
    "cj": "conjunto",
    "conj": "conjunto",
    "sta": "santa",
    "sto": "santo",
    "sao": "são",
}
LOWER_PARTICLES = {"de", "da", "do", "das", "dos", "e"}


def ascii_key(text: str) -> str:
    folded = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", folded).strip().lower()


@lru_cache(maxsize=1)
def _mapping() -> dict[str, dict[str, str]]:
    try:
        raw = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raw = {}
    return {
        "aliases": {ascii_key(k): v for k, v in (raw.get("aliases") or {}).items()},
        "cras": {ascii_key(k): v for k, v in (raw.get("cras") or {}).items()},
    }


def normalize_neighborhood(raw: str | None) -> str:
    if not raw or not raw.strip():
        return NOT_INFORMED
    words = re.split(r"[\s.]+", raw.strip())
    expanded = [ABBREVIATIONS.get(ascii_key(w), w) for w in words if w]
    key = ascii_key(" ".join(expanded))
    alias = _mapping()["aliases"].get(key)
    if alias:
        return alias
    titled = [
        w.lower() if i > 0 and w.lower() in LOWER_PARTICLES else w[:1].upper() + w[1:].lower()
        for i, w in enumerate(expanded)
    ]
    return " ".join(titled)


def normalize_city(raw: str | None) -> str:
    if not raw or not raw.strip():
        return NOT_INFORMED
    return " ".join(w[:1].upper() + w[1:].lower() for w in raw.strip().split())


def cras_for(neighborhood: str) -> str:
    if neighborhood == NOT_INFORMED:
        return NOT_INFORMED
    return _mapping()["cras"].get(ascii_key(neighborhood), NOT_MAPPED)
