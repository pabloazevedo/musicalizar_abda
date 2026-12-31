#!/usr/bin/env bash
# Musicalizar - Abda — entrypoint oficial: tudo em containers
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_TEST="$ROOT/docker/docker-compose.test.yml"

cd "$ROOT"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker é obrigatório para validar Musicalizar - Abda." >&2
  exit 1
fi

echo "== Validando compose de teste =="
docker compose -f "$COMPOSE_TEST" config >/dev/null

echo "== foundation-check =="
docker compose -f "$COMPOSE_TEST" run --rm --no-deps foundation-check

echo "== build API image =="
docker compose -f "$COMPOSE_TEST" build api-build

echo "== api-unit =="
docker compose -f "$COMPOSE_TEST" run --rm --no-deps api-unit

echo "== api-integration =="
docker compose -f "$COMPOSE_TEST" run --rm api-integration

echo "== api-security (anti-IDOR, RBAC, força bruta) =="
docker compose -f "$COMPOSE_TEST" run --rm api-security

echo "== deps-audit (pip-audit + npm audit: CVEs conhecidas) =="
docker compose -f "$COMPOSE_TEST" run --rm --no-deps deps-audit-api
docker compose -f "$COMPOSE_TEST" run --rm --no-deps deps-audit-web

echo "== secrets-scan (gitleaks: histórico git + árvore de trabalho) =="
docker compose -f "$COMPOSE_TEST" run --rm --no-deps secrets-scan

echo "== cleanup =="
docker compose -f "$COMPOSE_TEST" down -v --remove-orphans >/dev/null 2>&1 || true

echo "== test-all: OK =="
