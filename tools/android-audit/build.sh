#!/usr/bin/env bash
set -euo pipefail
audit_root="$(cd "$(dirname "$0")/../.." && pwd)"
audit_sdk="${ANDROID_SDK_ROOT:-/opt/homebrew/share/android-commandlinetools}"
audit_tools="$audit_sdk/build-tools/36.0.0"
audit_platform="$audit_sdk/platforms/android-36/android.jar"
audit_key="${CAHAYA_AUDIT_KEYSTORE:-/Users/wahyubudi/.android/debug.keystore}"
audit_build="$(mktemp -d /tmp/cahaya-gpu-build.XXXXXX)"
audit_output="${1:-$audit_build/cahaya-tahfidz-gpu.apk}"
mkdir -p "$audit_build/classes" "$audit_build/dex"
javac -source 8 -target 8 -classpath "$audit_platform" -d "$audit_build/classes" "$audit_root"/tools/android-audit/*.java
audit_classes=()
while IFS= read -r file; do audit_classes+=("$file"); done < <(find "$audit_build/classes" -name '*.class')
"$audit_tools/d8" --lib "$audit_platform" --min-api 23 --output "$audit_build/dex" "${audit_classes[@]}"
"$audit_tools/aapt2" compile --dir "$audit_root/tools/android-audit/res" -o "$audit_build/res.zip"
"$audit_tools/aapt2" link -I "$audit_platform" --manifest "$audit_root/tools/android-audit/AndroidManifest.xml" -o "$audit_build/base.apk" "$audit_build/res.zip"
jar uf "$audit_build/base.apk" -C "$audit_build/dex" classes.dex
"$audit_tools/zipalign" -f 4 "$audit_build/base.apk" "$audit_build/aligned.apk"
"$audit_tools/apksigner" sign --ks "$audit_key" --ks-key-alias androiddebugkey --ks-pass pass:android --key-pass pass:android --out "$audit_output" "$audit_build/aligned.apk"
"$audit_tools/apksigner" verify "$audit_output"
printf '%s\n' "$audit_output"
