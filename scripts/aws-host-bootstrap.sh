#!/usr/bin/env bash
# Roda no EC2 (sudo): extrai app e sobe compose AWS
set -euo pipefail

BUCKET="${1:?bucket}"
REGION="${2:?region}"
JWT="${3:?jwt}"
PGPASS="${4:?pg password}"

APP_DIR=/opt/musicalizar/app
mkdir -p "$APP_DIR"
if [[ -f /tmp/musicalizar.tgz ]]; then
  tar -xzf /tmp/musicalizar.tgz -C "$APP_DIR"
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
RUN_SEED=false
APP_VERSION=$(tr -d '[:space:]' <"$APP_DIR/VERSION" 2>/dev/null || echo 0.0.0)
EOF

cd "$APP_DIR"
docker compose -f docker/docker-compose.aws.yml --env-file .env.aws up -d --build

echo "Bootstrap OK — http://$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4 || echo localhost)"
