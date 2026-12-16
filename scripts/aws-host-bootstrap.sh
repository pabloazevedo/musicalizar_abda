#!/usr/bin/env bash
# Roda no EC2 (sudo): extrai app e sobe compose AWS
set -euo pipefail

BUCKET="${1:?bucket}"
REGION="${2:?region}"
JWT="${3:?jwt}"
PGPASS="${4:?pg password}"
SEED="${5:-true}"

APP_DIR=/opt/musicalizar/app
mkdir -p "$APP_DIR"
if [[ -f /tmp/musicalizar.tgz ]]; then
  tar --warning=no-unknown-keyword -xzf /tmp/musicalizar.tgz -C "$APP_DIR" 2>/dev/null \
    || tar -xzf /tmp/musicalizar.tgz -C "$APP_DIR"
fi

cat >"$APP_DIR/.env.aws" <<EOF
AWS_REGION=${REGION}
S3_UPLOADS_BUCKET=${BUCKET}
STORAGE_BACKEND=s3
POSTGRES_USER=musicalizar
POSTGRES_PASSWORD=${PGPASS}
POSTGRES_DB=musicalizar
JWT_ACCESS_SECRET=${JWT}
WHATSAPP_GATEWAY=fake
RUN_SEED=${SEED}
APP_VERSION=$(tr -d '[:space:]' <"$APP_DIR/VERSION" 2>/dev/null || echo 0.0.0)
EOF

cd "$APP_DIR"
# Prefer plugin; fallback to binário instalado no UserData
if docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE=(docker-compose)
elif [[ -x /usr/local/bin/docker-compose ]]; then
  COMPOSE=(/usr/local/bin/docker-compose)
else
  echo "docker compose não encontrado" >&2
  exit 1
fi
"${COMPOSE[@]}" -f docker/docker-compose.aws.yml --env-file .env.aws up -d --build

# Após o primeiro seed, desliga para não reprocessar em reinícios
if [[ "$SEED" == "true" ]]; then
  sed -i 's/^RUN_SEED=true$/RUN_SEED=false/' "$APP_DIR/.env.aws" || true
fi

echo "Bootstrap OK — http://$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4 || echo localhost)"
