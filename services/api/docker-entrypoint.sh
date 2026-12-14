#!/bin/sh
set -eu

# Suites de teste gerenciam migrate/seed sozinhas
case "${1:-}" in
  npm|npx|jest|node)
    if printf '%s' "$*" | grep -Eq 'test:|jest|process\.exit'; then
      exec "$@"
    fi
    ;;
esac

echo "Musicalizar - Abda · migrations…"
npx prisma migrate deploy

if [ "${RUN_SEED:-true}" = "true" ]; then
  echo "Musicalizar - Abda · seed…"
  npx ts-node --transpile-only prisma/seed.ts
fi

exec "$@"
