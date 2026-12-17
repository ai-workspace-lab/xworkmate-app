#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
# Flutter's macOS build calls `lipo -verify_arch arm64 x86_64` from PATH.
# Apple's lipo rejects several architectures in one call, so put the shim
# that checks them one at a time ahead of it. The Xcode build phase already
# does this; the Flutter tool step runs outside Xcode and needs it here too.
export PATH="$ROOT_DIR/scripts/xcode-tools:$PATH"
APP_DIR="$ROOT_DIR"
PUBSPEC_PATH="$ROOT_DIR/pubspec.yaml"
DIST_DIR="$ROOT_DIR/dist"
APP_NAME="${APP_NAME:-XWorkmate}"
FLUTTER_BIN="${FLUTTER:-flutter}"
BUILD_MODE="${BUILD_MODE:-release}"
APP_STORE_DEFINE="${APP_STORE_DEFINE:---dart-define=XWORKMATE_APP_STORE=${XWORKMATE_APP_STORE:-true}}"
BUNDLE_DSH_RUNTIME="${XWORKMATE_BUNDLE_DSH_RUNTIME:-true}"
SKIP_DISTRO_BUILD="${XWORKMATE_SKIP_DISTRO_BUILD:-false}"
SIGN_IDENTITY="${XWORKMATE_SIGN_IDENTITY:-}"
PRODUCTS_DIR_NAME="$(tr '[:lower:]' '[:upper:]' <<< "${BUILD_MODE:0:1}")${BUILD_MODE:1}"
FLUTTER_BUILD_STATE_DIR="${ROOT_DIR}/.dart_tool/flutter_build"
MACOS_BUILD_DIR="${ROOT_DIR}/build/macos"
NATIVE_ASSETS_DIR="${ROOT_DIR}/build/native_assets"
MACOS_PROJECT_FILE="$ROOT_DIR/macos/Runner.xcodeproj/project.pbxproj"
MACOS_APP_INFO_CONFIG="$ROOT_DIR/macos/Runner/Configs/AppInfo.xcconfig"
source "$ROOT_DIR/scripts/ci/apple_signing.sh"
APPLE_SIGNING_CLEANUP_COMMANDS=()
MACOS_SIGNING_PATCH_BACKUPS=()

cleanup_package_macos() {
  local entry original backup
  for entry in "${MACOS_SIGNING_PATCH_BACKUPS[@]}"; do
    original="${entry%%::*}"
    backup="${entry#*::}"
    if [[ -f "$backup" ]]; then
      mv "$backup" "$original"
    fi
  done
  apple_run_cleanup
}

trap cleanup_package_macos EXIT

remove_tree_with_retries() {
  local path="$1"
  local attempts="${2:-5}"
  local delay_seconds="${3:-1}"
  local try=1

  [[ -e "$path" ]] || return 0

  while (( try <= attempts )); do
    chmod -R u+w "$path" 2>/dev/null || true
    rm -rf "$path" 2>/dev/null || true

    if [[ ! -e "$path" ]]; then
      return 0
    fi

    if (( try == attempts )); then
      echo "Failed to remove generated path after ${attempts} attempts: $path" >&2
      return 1
    fi

    sleep "$delay_seconds"
    ((try++))
  done
}

backup_for_signing_patch() {
  local path="$1"
  local backup

  [[ -f "$path" ]] || return 0
  backup="$(mktemp "${RUNNER_TEMP:-/tmp}/xworkmate-macos-signing.XXXXXX")"
  cp "$path" "$backup"
  MACOS_SIGNING_PATCH_BACKUPS+=("${path}::${backup}")
}

patch_macos_project_for_ad_hoc_signing() {
  echo "Patching macOS project for ad-hoc signing during unsigned CI build..."
  backup_for_signing_patch "$MACOS_PROJECT_FILE"
  backup_for_signing_patch "$MACOS_APP_INFO_CONFIG"

  if [[ -f "$MACOS_PROJECT_FILE" ]]; then
    # SDK-qualified keys (KEY[sdk=macosx*]) override the unqualified key for
    # macOS SDK builds, so both forms must be neutralized. The previous
    # version of this patch only matched the qualified identity when its
    # value was exactly "Apple Development"; the App Store Release config
    # actually carries "3rd Party Mac Developer Application" there (and a
    # matching DEVELOPMENT_TEAM[sdk=macosx*]), which the old regex silently
    # skipped — CI kept trying to find a real "Mac App Distribution"
    # certificate despite the "ad-hoc" log message. Match any value instead
    # of a fixed string so this can't go stale again the same way.
    perl -0pi -e '
      s/CODE_SIGN_IDENTITY = "[^"]*";/CODE_SIGN_IDENTITY = "-";/g;
      s/"CODE_SIGN_IDENTITY\[sdk=macosx\*\]" = "[^"]*";/"CODE_SIGN_IDENTITY[sdk=macosx*]" = "-";/g;
      s/CODE_SIGN_STYLE = Automatic;/CODE_SIGN_STYLE = Manual;/g;
      s/DEVELOPMENT_TEAM = [^;]+;/DEVELOPMENT_TEAM = "";/g;
      s/"DEVELOPMENT_TEAM\[sdk=macosx\*\]" = [^;]+;/"DEVELOPMENT_TEAM[sdk=macosx*]" = "";/g;
    ' "$MACOS_PROJECT_FILE"
  fi

  if [[ -f "$MACOS_APP_INFO_CONFIG" ]]; then
    perl -0pi -e 's/^DEVELOPMENT_TEAM = .*$/DEVELOPMENT_TEAM =/mg' "$MACOS_APP_INFO_CONFIG"
  fi
}

if [[ ! -f "$PUBSPEC_PATH" ]]; then
  echo "Missing pubspec: $PUBSPEC_PATH" >&2
  exit 1
fi

eval "$(python3 "$ROOT_DIR/scripts/ci/build_version.py" --format shell)"
BUILD_DATE_LINE="$(sed -n 's/^build-date:[[:space:]]*//p' "$PUBSPEC_PATH" | head -n 1)"
BUILD_ID_LINE="$(sed -n 's/^build-id:[[:space:]]*//p' "$PUBSPEC_PATH" | head -n 1)"
GIT_BUILD_DATE="$(cd "$ROOT_DIR" && git show -s --format=%cs HEAD 2>/dev/null || true)"
GIT_BUILD_COMMIT="$(cd "$ROOT_DIR" && git rev-parse --short HEAD 2>/dev/null || true)"

APP_VERSION="$DISPLAY_VERSION"
APP_RELEASE_VERSION="$PLATFORM_RELEASE_VERSION"
APP_BUILD="$BUILD_NUMBER"
APP_BUILD_DATE="${GIT_BUILD_DATE:-${BUILD_DATE_LINE:-unknown}}"
APP_BUILD_COMMIT="${GIT_BUILD_COMMIT:-${BUILD_ID_LINE:-unknown}}"

TARGET_ARCH=""
if [[ -n "${ARCH:-}" ]]; then
  TARGET_ARCH="$ARCH"
  [[ "$TARGET_ARCH" == "x64" ]] && TARGET_ARCH="x86_64"
  export ARCHS="$TARGET_ARCH"
  export FLUTTER_XCODE_ARCHS="$TARGET_ARCH"
  export FLUTTER_XCODE_ONLY_ACTIVE_ARCH="NO"
fi

BUILD_APP_PATH="$APP_DIR/build/macos/Build/Products/$PRODUCTS_DIR_NAME/$APP_NAME.app"
DIST_APP_PATH="$DIST_DIR/$APP_NAME.app"
if [[ -n "$TARGET_ARCH" ]]; then
  DIST_DMG_PATH="$DIST_DIR/$APP_NAME-$APP_VERSION-$TARGET_ARCH.dmg"
else
  DIST_DMG_PATH="$DIST_DIR/$APP_NAME-$APP_VERSION.dmg"
fi
mkdir -p "$DIST_DIR"

echo "Building $APP_NAME $APP_VERSION ($APP_BUILD) for macOS..."
# Flutter caches native-asset installation state under .dart_tool/flutter_build,
# but Xcode consumes the copied frameworks from build/native_assets/macos.
# Reset both locations so packaging cannot reuse a stale stamp or stale layout.
remove_tree_with_retries "$FLUTTER_BUILD_STATE_DIR"
remove_tree_with_retries "$MACOS_BUILD_DIR"
remove_tree_with_retries "$NATIVE_ASSETS_DIR"

if [[ -n "${APPLE_CERT_P12_BASE64:-}" &&
      -n "${APPLE_CERT_PASSWORD:-}" &&
      -n "${APPLE_KEYCHAIN_PASSWORD:-}" ]]; then
  echo "Provisioning Apple signing certificate for macOS build..."
  apple_setup_signing_keychain
else
  echo "Apple signing secrets not set; building macOS app with ad-hoc signing."
  patch_macos_project_for_ad_hoc_signing
fi

BUILD_ARGS=(
  "$FLUTTER_BIN" build macos
  "--$BUILD_MODE"
  --build-name="$APP_RELEASE_VERSION"
  --build-number="$APP_BUILD"
  --dart-define="XWORKMATE_DISPLAY_VERSION=$APP_VERSION"
  --dart-define="XWORKMATE_BUILD_NUMBER=$APP_BUILD"
  --dart-define="XWORKMATE_BUILD_DATE=$APP_BUILD_DATE"
  --dart-define="XWORKMATE_BUILD_COMMIT=$APP_BUILD_COMMIT"
  "$APP_STORE_DEFINE"
)
[[ -n "${XWORKMATE_ACCOUNT_BASE_URL:-}" ]] && BUILD_ARGS+=("--dart-define=XWORKMATE_ACCOUNT_BASE_URL=${XWORKMATE_ACCOUNT_BASE_URL}")
[[ -n "${XWORKMATE_MANAGED_BRIDGE_URL:-}" ]] && BUILD_ARGS+=("--dart-define=XWORKMATE_MANAGED_BRIDGE_URL=${XWORKMATE_MANAGED_BRIDGE_URL}")

(
  cd "$APP_DIR"
  "${BUILD_ARGS[@]}"
)

if [[ ! -d "$BUILD_APP_PATH" ]]; then
  echo "Expected app bundle not found: $BUILD_APP_PATH" >&2
  exit 1
fi

verify_bundle_signature() {
  local app_path="$1"
  echo "Verifying code signature: $app_path"
  codesign --verify --deep --verbose=2 "$app_path"
}

validate_bundle_dependencies() {
  local app_path="$1"
  bash "$ROOT_DIR/scripts/validate-macos-app-bundle.sh" "$app_path"
}

if [[ -n "$TARGET_ARCH" ]]; then
  echo "Verifying target architecture ($TARGET_ARCH)..."
  lipo "$BUILD_APP_PATH/Contents/MacOS/$APP_NAME" -verify_arch "$TARGET_ARCH"
fi

echo "Validating export compliance metadata..."
bash "$ROOT_DIR/scripts/check-apple-export-compliance.sh" "$BUILD_APP_PATH"
validate_bundle_dependencies "$BUILD_APP_PATH"

rm -rf "$DIST_APP_PATH" "$DIST_DMG_PATH"
ditto "$BUILD_APP_PATH" "$DIST_APP_PATH"

if [[ "$BUNDLE_DSH_RUNTIME" == "true" && -d "$ROOT_DIR/dsh-distro" ]]; then
  echo "Bundling DSH runtime into $DIST_APP_PATH/Contents/Resources/dsh-runtime..."
  if [[ "$SKIP_DISTRO_BUILD" != "true" ]]; then
    if [[ ! -d "$ROOT_DIR/dsh-distro/node_modules" ]]; then
      pnpm -C "$ROOT_DIR/dsh-distro" install --prefer-offline
    fi
    pnpm -C "$ROOT_DIR/dsh-distro" run build
  fi
  node "$ROOT_DIR/scripts/bundle-dsh-runtime.mjs" --bundle-node
  TARGET_RUNTIME="$DIST_APP_PATH/Contents/Resources/dsh-runtime"
  rm -rf "$TARGET_RUNTIME"
  mkdir -p "$DIST_APP_PATH/Contents/Resources"
  cp -a "$ROOT_DIR/build/dsh-runtime" "$TARGET_RUNTIME"
  chmod +x "$TARGET_RUNTIME/node/bin/node" "$TARGET_RUNTIME/dist/host.mjs"
  if [[ ! -x "$TARGET_RUNTIME/node/bin/node" || ! -f "$TARGET_RUNTIME/dist/host.mjs" ]]; then
    echo "Bundled DSH runtime is incomplete under $TARGET_RUNTIME" >&2
    exit 1
  fi
fi

CODESIGN_FLAGS=(--force --sign "${SIGN_IDENTITY:--}")
if [[ -n "$SIGN_IDENTITY" && "$SIGN_IDENTITY" != "-" ]]; then
  CODESIGN_FLAGS+=(--options runtime --timestamp)
else
  CODESIGN_FLAGS+=(--timestamp=none)
fi

echo "Re-signing app bundle to account for manual additions..."
# Components must be signed from inside out.
# 1. Sign all dylibs and frameworks
find "$DIST_APP_PATH/Contents/Frameworks" -name "*.dylib" -type f | while read -r dylib; do
  echo "Signing nested dylib: $dylib"
  codesign "${CODESIGN_FLAGS[@]}" "$dylib"
done

find "$DIST_APP_PATH/Contents/Frameworks" -name "*.framework" -type d | while read -r framework; do
  echo "Signing nested framework: $framework"
  codesign "${CODESIGN_FLAGS[@]}" "$framework"
done

if [[ -x "$DIST_APP_PATH/Contents/Resources/dsh-runtime/node/bin/node" ]]; then
  echo "Signing bundled Node runtime..."
  codesign "${CODESIGN_FLAGS[@]}" "$DIST_APP_PATH/Contents/Resources/dsh-runtime/node/bin/node"
fi

# 2. Sign the main executable, preserving embedded entitlements
echo "Signing main executable..."
codesign "${CODESIGN_FLAGS[@]}" --preserve-metadata=entitlements "$DIST_APP_PATH/Contents/MacOS/$APP_NAME"

# 3. Finally sign the app bundle itself, preserving sandbox/network entitlements
echo "Signing app bundle..."
codesign "${CODESIGN_FLAGS[@]}" --preserve-metadata=entitlements "$DIST_APP_PATH"

verify_bundle_signature "$DIST_APP_PATH"
validate_bundle_dependencies "$DIST_APP_PATH"

echo "Packaging DMG..."
DMG_VOLUME_NAME="$APP_NAME" "$ROOT_DIR/scripts/create-dmg.sh" "$DIST_APP_PATH" "$DIST_DMG_PATH"

echo "App bundle: $DIST_APP_PATH"
echo "DMG: $DIST_DMG_PATH"
