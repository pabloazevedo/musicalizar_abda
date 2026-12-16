#!/usr/bin/env bash
# Carga: formulários + persistência (API)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

BASE_URL="${BASE_URL:-http://localhost:3000}"
LOAD_USERS="${LOAD_USERS:-6}"
LOAD_LOOPS="${LOAD_LOOPS:-2}"

echo "== load-test-forms BASE_URL=${BASE_URL} USERS=${LOAD_USERS} LOOPS=${LOAD_LOOPS} =="

# Roda no container da API (tem httpx)
docker compose -f "$ROOT/docker/docker-compose.yml" cp \
  "$ROOT/scripts/load-test-forms.py" api:/tmp/load-test-forms.py

docker compose -f "$ROOT/docker/docker-compose.yml" exec -T \
  -e BASE_URL=http://127.0.0.1:3000 \
  -e LOAD_USERS="$LOAD_USERS" \
  -e LOAD_LOOPS="$LOAD_LOOPS" \
  -e EMAIL="${EMAIL:-coord@musicalizar.abda}" \
  -e PASSWORD="${PASSWORD:-Coord123!}" \
  api python /tmp/load-test-forms.py
