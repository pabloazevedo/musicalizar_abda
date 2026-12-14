#!/bin/sh
# Musicalizar - Abda — checagem da fundação em container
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
ok "architecture docs"

test -f docs/adr/ADR-001-stack-enxuta.md || fail "missing ADR-001"
test -f docs/adr/ADR-002-isolamento-professor.md || fail "missing ADR-002"
test -f docs/adr/ADR-003-whatsapp-jobs.md || fail "missing ADR-003"
test -f docs/adr/ADR-004-testes-containers.md || fail "missing ADR-004"
test -f docs/adr/ADR-005-aws-deployment.md || fail "missing ADR-005"
test -f docs/architecture/10-aws-deploy.md || fail "missing aws deploy doc"
test -f infra/aws/cloudformation/low-cost.yml || fail "missing low-cost CloudFormation"
test -f docker/docker-compose.aws.yml || fail "missing docker-compose.aws.yml"
test -f scripts/aws-deploy.sh || fail "missing aws-deploy.sh"
ok "ADRs"

test -f .gitignore || fail "missing .gitignore"
grep -q '\.env' .gitignore || fail ".gitignore must ignore .env"
ok ".gitignore"

test -f docker/docker-compose.yml || fail "missing docker-compose.yml"
test -f docker/docker-compose.test.yml || fail "missing docker-compose.test.yml"
test -f scripts/test-all.sh || fail "missing test-all.sh"
ok "docker + scripts"

test -f services/api/app/main.py || fail "missing FastAPI main"
test -f services/api/requirements.txt || fail "missing API requirements"
test -f services/api/Dockerfile || fail "missing API Dockerfile"
test -f apps/web/src/main.tsx || fail "missing React main"
test -f apps/web/package.json || fail "missing web package.json"
test -f apps/web/Dockerfile || fail "missing web Dockerfile"
ok "Python API + Ant Design web scaffold"

test -f VERSION || fail "missing VERSION"
grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+' VERSION || fail "VERSION must be SemVer"
test -f CHANGELOG.md || fail "missing CHANGELOG.md"
test -f docs/architecture/09-versionamento.md || fail "missing versioning doc"
test -f scripts/bump-version.sh || fail "missing bump-version.sh"
ok "versioning"

grep -q 'Musicalizar - Abda' docs/architecture/00-PROMPT0-FUNDACAO.md \
  || fail "system name missing in Prompt 0"
ok "system name Musicalizar - Abda"

echo "== foundation-check passed =="
