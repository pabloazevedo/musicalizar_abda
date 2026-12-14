#!/usr/bin/env bash
# Musicalizar - Abda — builds de release (requer Flutter SDK no host ou CI)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$ROOT/apps/mobile"
API_BASE_URL="${API_BASE_URL:-http://localhost:3000/api/v1}"

if ! command -v flutter >/dev/null 2>&1; then
  echo "Flutter SDK necessário no PATH para builds nativos." >&2
  echo "Alternativa em container (apenas android apk example):" >&2
  echo "  docker run --rm -v \"$APP:/app\" -w /app ghcr.io/cirruslabs/flutter:stable flutter build apk --release" >&2
  exit 1
fi

cd "$APP"
flutter pub get

echo "== android apk =="
flutter build apk --release --dart-define=API_BASE_URL="$API_BASE_URL"

case "$(uname -s)" in
  Darwin)
    echo "== macOS =="
    flutter build macos --release --dart-define=API_BASE_URL="$API_BASE_URL" || true
    echo "== iOS (sem signing automático) =="
    flutter build ios --release --no-codesign --dart-define=API_BASE_URL="$API_BASE_URL" || true
    ;;
  Linux)
    echo "== Linux =="
    flutter build linux --release --dart-define=API_BASE_URL="$API_BASE_URL" || true
    ;;
  MINGW*|MSYS*|CYGWIN*|Windows_NT)
    echo "== Windows =="
    flutter build windows --release --dart-define=API_BASE_URL="$API_BASE_URL" || true
    ;;
esac

echo "== build-release: comandos executados =="
