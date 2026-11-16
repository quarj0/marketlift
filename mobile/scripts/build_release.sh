#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${MARKETLIFT_API_URL:=https://api.marketlift.com.br}"
: "${MARKETLIFT_WEBSOCKET_ORIGIN:=https://marketlift.com.br}"
if [[ "$MARKETLIFT_API_URL" != https://* || "$MARKETLIFT_WEBSOCKET_ORIGIN" != https://* ]]; then
  echo 'Release endpoints must use HTTPS.' >&2
  exit 1
fi
if [[ ! -f android/key.properties ]]; then
  echo 'Configure android/key.properties before building a signed release. See docs/PLAY_STORE.md.' >&2
  exit 1
fi
flutter analyze --no-fatal-infos
flutter test
flutter build appbundle --release \
  --dart-define="MARKETLIFT_API_URL=$MARKETLIFT_API_URL" \
  --dart-define="MARKETLIFT_WEBSOCKET_ORIGIN=$MARKETLIFT_WEBSOCKET_ORIGIN" "$@"
