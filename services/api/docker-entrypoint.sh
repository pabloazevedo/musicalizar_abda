#!/bin/sh
set -e

echo "Waiting for database..."
python - <<'PY'
import os, time
import psycopg

url = os.environ.get("DATABASE_URL", "")
# psycopg wants postgresql:// without +psycopg
dsn = url.replace("postgresql+psycopg://", "postgresql://").replace("postgres://", "postgresql://")
for i in range(60):
    try:
        with psycopg.connect(dsn) as conn:
            conn.execute("SELECT 1")
        print("Database is ready")
        break
    except Exception as e:
        print(f"DB not ready ({e}); retry {i+1}/60")
        time.sleep(1)
else:
    raise SystemExit("Database never became ready")
PY

python -m scripts.bootstrap_db
python -c "from alembic.config import Config; from alembic import command; c=Config('alembic.ini'); command.stamp(c, 'head')" || true

if [ "${RUN_SEED:-false}" = "true" ] || [ "${RUN_SEED:-false}" = "True" ]; then
  python -m scripts.seed
fi

exec "$@"
