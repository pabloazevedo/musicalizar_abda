#!/usr/bin/env bash
# Smoke HTTP contra o EIP da stack de baixo custo
set -euo pipefail

STACK_NAME="${STACK_NAME:-musicalizar-abda}"
AWS_REGION="${AWS_REGION:-sa-east-1}"

if [[ -n "${APP_URL:-}" ]]; then
  BASE="$APP_URL"
else
  IP="$(aws cloudformation describe-stacks \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='PublicIP'].OutputValue | [0]" \
    --output text)"
  BASE="http://${IP}"
fi

echo "== smoke ${BASE} =="
curl -fsS -o /dev/null -w "web %{http_code}\n" "${BASE}/"
curl -fsS "${BASE}/api/v1/version" || curl -fsS "${BASE}/version"
echo
echo "== smoke OK =="
