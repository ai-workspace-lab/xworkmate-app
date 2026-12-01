#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODE="release"
SKIP_DISTRO_INSTALL="false"

for arg in "$@"; do
  case "$arg" in
    --debug)
      MODE="debug"
      ;;
    --release)
      MODE="release"
      ;;
    --skip-install)
      SKIP_DISTRO_INSTALL="true"
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 2
      ;;
  esac
done

echo "[build-macos-distro] Root: $ROOT_DIR (mode=$MODE)"

if [[ "$SKIP_DISTRO_INSTALL" != "true" ]]; then
  pnpm -C "$ROOT_DIR/dsh-distro" install
fi
pnpm -C "$ROOT_DIR/dsh-distro" run build
pnpm -C "$ROOT_DIR/dsh-distro" run typecheck
pnpm -C "$ROOT_DIR/dsh-distro" run test
node "$ROOT_DIR/dsh-distro/scripts/verify-distro.mjs"

node "$ROOT_DIR/scripts/bundle-dsh-runtime.mjs" --bundle-node

cd "$ROOT_DIR"
flutter analyze
flutter test

APP_PATH=""
if [[ "$MODE" == "release" ]]; then
  if flutter build macos --release; then
    APP_PATH="$ROOT_DIR/build/macos/Build/Products/Release/XWorkmate.app"
  else
    echo "[build-macos-distro] Release build failed (likely signing config); falling back to debug macOS build..."
    flutter build macos --debug
    APP_PATH="$ROOT_DIR/build/macos/Build/Products/Debug/XWorkmate.app"
  fi
else
  flutter build macos --debug
  APP_PATH="$ROOT_DIR/build/macos/Build/Products/Debug/XWorkmate.app"
fi

if [[ ! -d "$APP_PATH" ]]; then
  echo "[build-macos-distro] Expected macOS app bundle not found: $APP_PATH" >&2
  exit 1
fi

TARGET_RUNTIME="$APP_PATH/Contents/Resources/dsh-runtime"
rm -rf "$TARGET_RUNTIME"
mkdir -p "$APP_PATH/Contents/Resources"
cp -a "$ROOT_DIR/build/dsh-runtime" "$TARGET_RUNTIME"
chmod +x "$TARGET_RUNTIME/node/bin/node" "$TARGET_RUNTIME/dist/host.mjs"

# Refresh ad-hoc signature on bundled native binaries and the app bundle itself
# without recursively sealing thousands of JS files in node_modules.
codesign --force --sign - "$TARGET_RUNTIME/node/bin/node"
codesign --force --sign - "$APP_PATH"

echo "[build-macos-distro] PASS: Built turnkey macOS app at $APP_PATH"
