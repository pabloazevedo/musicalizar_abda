#!/bin/sh
# Musicalizar - Abda — checagem da fundação (Prompt 0) em container
set -eu

fail() {
  echo "FAIL: $1" >&2
  exit 1
}

ok() {
  echo "OK: $1"
}

echo "== Musicalizar - Abda · foundation-check =="

test -f docs/architecture/00-PROMPT0-FUNDACAO.md || fail "missing Prompt 0 index"
test -f docs/architecture/01-stack-e-decisoes.md || fail "missing stack doc"
test -f docs/architecture/02-modelo-dados-isolamento.md || fail "missing data model doc"
test -f docs/architecture/03-contratos-e-fluxos.md || fail "missing contracts doc"
test -f docs/architecture/04-seguranca-e-testes.md || fail "missing security doc"
test -f docs/architecture/05-matriz-agentes-fase1.md || fail "missing agents matrix"
ok "architecture docs"

test -f docs/adr/ADR-001-stack-enxuta.md || fail "missing ADR-001"
test -f docs/adr/ADR-002-isolamento-professor.md || fail "missing ADR-002"
test -f docs/adr/ADR-003-whatsapp-jobs.md || fail "missing ADR-003"
test -f docs/adr/ADR-004-testes-containers.md || fail "missing ADR-004"
ok "ADRs"

test -f .gitignore || fail "missing .gitignore"
grep -q '\.env' .gitignore || fail ".gitignore must ignore .env"
grep -q 'node_modules' .gitignore || fail ".gitignore must ignore node_modules"
grep -q '\.dart_tool' .gitignore || fail ".gitignore must ignore .dart_tool"
ok ".gitignore"

test -f docker/docker-compose.yml || fail "missing docker-compose.yml"
test -f docker/docker-compose.test.yml || fail "missing docker-compose.test.yml"
test -f scripts/test-all.sh || fail "missing test-all.sh"
ok "docker + scripts"

test -f services/api/prisma/schema.prisma || fail "missing prisma schema"
test -f services/api/src/main.ts || fail "missing API main"
test -f services/api/openapi.yaml || fail "missing openapi"
test -f apps/mobile/pubspec.yaml || fail "missing Flutter pubspec"
test -f apps/mobile/lib/main.dart || fail "missing Flutter main"
ok "Fase 1 scaffold"

test -f docs/architecture/07-fase2.md || fail "missing Fase 2 doc"
test -f apps/mobile/lib/screens/students_screen.dart || fail "missing students UI"
test -f apps/mobile/lib/screens/attendance_screen.dart || fail "missing attendance UI"
test -f apps/mobile/lib/screens/notices_screen.dart || fail "missing notices UI"
test -f scripts/build-release.sh || fail "missing build-release.sh"
ok "Fase 2 artifacts"

# Nome oficial do sistema nas specs
grep -q 'Musicalizar - Abda' docs/architecture/00-PROMPT0-FUNDACAO.md \
  || fail "system name missing in Prompt 0"
ok "system name Musicalizar - Abda"

echo "== foundation-check passed =="
