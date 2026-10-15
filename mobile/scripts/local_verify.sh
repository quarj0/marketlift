#!/usr/bin/env bash
# Repeatable Android preflight for local QA. Run from any directory.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

API_URL="${MARKETLIFT_API_URL:-https://api.marketlift.com.br}"
ORIGIN="${MARKETLIFT_WEBSOCKET_ORIGIN:-https://marketlift.com.br}"
API_URL="${API_URL%/}"

if ! command -v flutter >/dev/null 2>&1; then
  printf 'Flutter is missing from PATH. Install the stable Flutter SDK first.\n' >&2
  exit 1
fi
if ! command -v dart >/dev/null 2>&1; then
  printf 'Dart is missing from PATH (it normally ships with Flutter).\n' >&2
  exit 1
fi

printf '\n== Marketlift mobile local preflight ==\n'
printf 'API: %s\nAllowed WebSocket origin: %s\n' "$API_URL" "$ORIGIN"
printf '\n== Device and toolchain status ==\n'
flutter --version
flutter devices

if [[ "${SKIP_API_CHECK:-0}" != "1" ]] && command -v curl >/dev/null 2>&1; then
  printf '\n== Public backend health (no credentials sent) ==\n'
  # The deployed API can lag behind the backend source. A missing health
  # endpoint must not prevent *offline* analysis/build, but always warn.
  if status=$(curl --silent --show-error --max-time 15 \
    --output /dev/null --write-out '%{http_code}' \
    "$API_URL/api/v1/health/"); then
    if [[ "$status" == "200" ]]; then
      printf 'Health endpoint: HTTP 200\n'
    else
      printf 'WARNING: backend health returned HTTP %s. Build continues, but live API flows remain unverified.\n' "$status" >&2
    fi
  else
    printf 'WARNING: backend not reachable. Build continues; check network before device testing.\n' >&2
  fi
fi

printf '\n== Generate/configure native runners and dependencies ==\n'
bash scripts/configure_native.sh

printf '\n== Static analysis ==\n'
flutter analyze --no-fatal-infos

printf '\n== Automated tests ==\n'
flutter test

printf '\n== Build Android debug APK (no store signing required) ==\n'
flutter build apk --debug \
  --dart-define="MARKETLIFT_API_URL=$API_URL" \
  --dart-define="MARKETLIFT_WEBSOCKET_ORIGIN=$ORIGIN"

APK="build/app/outputs/flutter-apk/app-debug.apk"
if [[ ! -s "$APK" ]]; then
  printf 'Expected Android APK is missing: %s\n' "$APK" >&2
  exit 1
fi
printf '\nAndroid debug APK ready: %s\n' "$PWD/$APK"
if command -v adb >/dev/null 2>&1; then
  printf 'To install onto a connected Android device: adb install -r "%s"\n' "$APK"
fi
printf 'For hot reload, run: flutter run --dart-define=MARKETLIFT_API_URL=%s --dart-define=MARKETLIFT_WEBSOCKET_ORIGIN=%s\n' "$API_URL" "$ORIGIN"
printf 'Complete the manual QA matrix in docs/LOCAL_TESTING.md.\n'
