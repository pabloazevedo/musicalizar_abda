#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
E2E="$ROOT/e2e"
BASE_URL="${BASE_URL:-http://localhost:8080}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

echo "== ui-e2e-forms BASE_URL=$BASE_URL =="

if ! curl -sf -o /dev/null "$BASE_URL/"; then
  echo "Frontend inacessível em $BASE_URL — suba o stack local (docker compose) antes." >&2
  exit 1
fi

cd "$E2E"

if [[ ! -d node_modules/@playwright/test ]]; then
  npm install
fi

npx playwright install chromium

export BASE_URL
echo "== forms-persist (preenchimento + persistência via UI) =="
npx playwright test tests/forms-persist.spec.ts "$@"

if [[ "${UI_LOAD:-0}" == "1" ]]; then
  echo "== ui-load-forms (workers=${UI_LOAD_WORKERS:-2} loops=${UI_LOAD_LOOPS:-1}) =="
  UI_LOAD_LOOPS="${UI_LOAD_LOOPS:-1}" UI_LOAD_WORKERS="${UI_LOAD_WORKERS:-2}" \
    npx playwright test tests/ui-load-forms.spec.ts --workers="${UI_LOAD_WORKERS:-2}"
fi

echo "== ui-e2e-forms: OK =="
