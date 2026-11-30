# GPU audit wrapper

Diagnostic Android app for the production Cahaya Tahfiz website. Its package is
`com.cahayatahfidz.audit.gpu`, deliberately separate from the existing software
rendering audit APK (`com.cahayatahfidz.audit`). Their signing certificates differ;
do not uninstall the old app to install this build. Existing learner/session data
in the old package is retained and is not copied into the diagnostic package.

The Activity uses `singleTask` so reopening the launcher does not stack WebViews.
The wrapper uses Android's default hardware acceleration, supports fullscreen
custom views and forwards the Back button to cancellable web UI handlers before
falling back to WebView history. It pauses/resumes the WebView with the activity
and destroys it on exit. It now requests notification, vibration, boot and exact-alarm permissions, plus
foreground GPS only when the user asks for location. The native bridge persists
reminder settings and schedules one next alarm per enabled reminder/prayer;
receiving an alarm schedules the next day using the saved coordinates and device
timezone. Boot, clock/timezone changes and APK updates restore schedules. Alarm
permission can be granted in Android settings; without it Android may delay delivery.
Force-stopping the app suspends alarms until reopening, as expected on Android.

Notification links are restricted to known in-app routes. External top-level HTTPS
navigation opens in the browser. No microphone permission or production auth-link
integration has been added. Only serve trusted content/frames in this diagnostic
WebView: addJavascriptInterface is exposed to subframes. A distribution wrapper
should use an origin-scoped AndroidX WebMessageListener and disable debugging.
Prayer times use the same astronomical approximation as the website, not a verified
regional Kemenag timetable. The sound channel uses the system notification tone;
it does not contain a full adzan recording.
Debugging is enabled for ADB tests. This is not a production-distribution APK.

Build with Android SDK 36/build tools 36.0.0, a JDK, `rg`, and a debug keystore:

```sh
bash tools/android-audit/build.sh /tmp/cahaya-tahfidz-gpu.apk
adb install --no-incremental -r /tmp/cahaya-tahfidz-gpu.apk
adb shell am start -n com.cahayatahfidz.audit.gpu/.MainActivity
```

Override `ANDROID_SDK_ROOT` and `CAHAYA_AUDIT_KEYSTORE` as needed. Never use a
production signing key for this debug wrapper. Builds use a new temporary working
directory and do not clean or overwrite the original installed package.

Forward the running WebView DevTools socket to port 9223, then run the playtest
with Python and `websocket-client` installed:

```sh
python scripts/auditWorld3d.py 9223
```

The playtest uses a guest session in the isolated audit app, real DevTools touch
events and read-only canvas telemetry. It checks camera-relative joystick input,
release, jump/landing, mute continuity, camera orbit, dialog pause/resume and GPU
resource cleanup when leaving the world. Keep the physical device awake and
foregrounded throughout measurement; a hidden WebView pauses animation frames.

Launcher reopening preserves the active WebView/game. Only an explicit nonempty notification `route` extra requests navigation through the route allowlist. Build 0.21.8-audit.2 includes this resume fix.
