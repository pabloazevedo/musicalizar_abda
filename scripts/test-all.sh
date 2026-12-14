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

echo "== api-security =="
docker compose -f "$COMPOSE_TEST" run --rm api-security

echo "== flutter-test =="
docker compose -f "$COMPOSE_TEST" run --rm --no-deps flutter-test

echo "== cleanup =="
docker compose -f "$COMPOSE_TEST" down -v --remove-orphans >/dev/null 2>&1 || true

echo "== test-all: OK (Fase 2) =="
