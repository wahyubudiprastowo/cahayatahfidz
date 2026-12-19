#!/usr/bin/env bash
# Builds the signed Play Store bundle from the single Gradle source of truth
# (app/src/main). The legacy root *.java / AndroidManifest.xml next to this
# script are NOT compiled; never reintroduce the manual javac/aapt2 path.
set -euo pipefail

rel_dir="$(cd "$(dirname "$0")" && pwd)"
rel_root="$(cd "$rel_dir/../.." && pwd)"
out_aab="${1:-$rel_root/docs/play-store/cahaya-tahfidz-release.aab}"

: "${CAHAYA_RELEASE_KEYSTORE:?Set CAHAYA_RELEASE_KEYSTORE ke file .jks rilis}"
: "${CAHAYA_RELEASE_STOREPASS:?Set CAHAYA_RELEASE_STOREPASS ke store password rilis}"
: "${CAHAYA_RELEASE_KEY_ALIAS:?Set CAHAYA_RELEASE_KEY_ALIAS ke alias kunci rilis}"
: "${CAHAYA_RELEASE_KEYPASS:?Set CAHAYA_RELEASE_KEYPASS ke key password rilis}"
if [ ! -f "$CAHAYA_RELEASE_KEYSTORE" ]; then
  printf 'Keystore rilis tidak ditemukan: %s\n' "$CAHAYA_RELEASE_KEYSTORE" >&2
  exit 1
fi

export PATH="/opt/homebrew/bin:$PATH"
if [ -z "${ANDROID_HOME:-}" ] && [ -d /opt/homebrew/share/android-commandlinetools ]; then
  export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
fi
if [ -n "${ANDROID_HOME:-}" ]; then
  export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$ANDROID_HOME}"
fi
if [ -x "$rel_dir/gradlew" ]; then
  gradle_cmd=("$rel_dir/gradlew")
else
  gradle_cmd=("$(command -v gradle || true)")
fi
if [ -z "${gradle_cmd[0]}" ] || [ ! -x "${gradle_cmd[0]}" ]; then
  printf 'Gradle tidak ditemukan. Pasang Gradle atau tambahkan gradlew.\n' >&2
  exit 1
fi

# Version code sanity check: refuse to build over an existing bundle with the
# same or newer versionCode, which Play Console rejects on upload.
version_code="$(sed -nE 's/^[[:space:]]*versionCode[[:space:]]+([0-9]+).*/\1/p' "$rel_dir/app/build.gradle" | head -1)"
if [ -z "$version_code" ]; then
  printf 'versionCode tidak ditemukan di app/build.gradle\n' >&2
  exit 1
fi
if [ -f "$out_aab" ] && command -v bundletool >/dev/null 2>&1; then
  previous_code="$(bundletool dump manifest --bundle="$out_aab" --xpath /manifest/@android:versionCode 2>/dev/null | tr -dc '0-9' || true)"
  if [ -n "$previous_code" ] && [ "$version_code" -le "$previous_code" ]; then
    printf 'versionCode %s tidak lebih baru dari AAB sebelumnya (%s). Naikkan dulu.\n' "$version_code" "$previous_code" >&2
    exit 1
  fi
fi

"${gradle_cmd[@]}" -p "$rel_dir" :app:bundleRelease --no-daemon

built_aab="$rel_dir/app/build/outputs/bundle/release/app-release.aab"
if [ ! -f "$built_aab" ]; then
  printf 'Gradle selesai tetapi AAB tidak ditemukan: %s\n' "$built_aab" >&2
  exit 1
fi

mkdir -p "$(dirname "$out_aab")"
cp -f "$built_aab" "$out_aab"

if command -v bundletool >/dev/null 2>&1; then
  bundletool validate --bundle="$out_aab"
  printf 'versionCode AAB: %s\n' "$version_code"
fi
printf 'Built & validated release AAB: %s\n' "$out_aab"
