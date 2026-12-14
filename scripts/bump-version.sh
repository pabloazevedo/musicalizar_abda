#!/usr/bin/env bash
# Bump SemVer no monorepo Musicalizar - Abda
# Uso: ./scripts/bump-version.sh 0.3.1
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NEW="${1:-}"

if [[ -z "$NEW" ]]; then
  echo "Uso: $0 <major.minor.patch>" >&2
  echo "Atual: $(tr -d '[:space:]' < "$ROOT/VERSION")" >&2
  exit 1
fi

if ! [[ "$NEW" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][0-9A-Za-z.+-]+)?$ ]]; then
  echo "Versão inválida: $NEW (esperado SemVer, ex.: 0.3.1)" >&2
  exit 1
fi

OLD="$(tr -d '[:space:]' < "$ROOT/VERSION")"
echo "$NEW" > "$ROOT/VERSION"
# package.json do web
if [[ -f "$ROOT/apps/web/package.json" ]]; then
  python3 - <<PY
import json
from pathlib import Path
p = Path("$ROOT/apps/web/package.json")
data = json.loads(p.read_text())
data["version"] = "$NEW"
p.write_text(json.dumps(data, indent=2) + "\n")
PY
fi

echo "VERSION: $OLD → $NEW"
echo "Atualize CHANGELOG.md [Unreleased] → [$NEW] e crie a tag git: git tag -a v$NEW -m \"v$NEW\""
