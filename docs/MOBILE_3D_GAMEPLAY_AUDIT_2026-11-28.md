# Jelajah 3D — gameplay and performance audit

Device: Mi A1, Android 14, ADB `43f2a2750704`.
Performance/gameplay baseline deployment: `74e5c549-fc9e-4e38-b97a-6a5332be0c3f`.
Compact UI follow-up deployment: `0b028940-e8bd-4e43-93fb-188021ecff60`.

## Installed Android builds

The original `com.cahayatahfidz.audit` APK forces WebView software rendering with
`setLayerType(1, null)`, confirmed by inspecting its installed APK. It requests
INTERNET only. Its certificate does not match the available debug keystore, so
it cannot be updated in place without its original signing key.

The new diagnostic `com.cahayatahfidz.audit.gpu` app (label **Cahaya Tahfidz GPU**)
was built, signed, installed and tested alongside the original. Original package
data was retained. The new package has separate guest/session data. Maintained
source and build instructions are in `tools/android-audit/`. The generated APK
is `artifacts/android/cahaya-tahfidz-gpu.apk` (intentionally gitignored).

This wrapper enables default GPU rendering and implements fullscreen custom
views, Activity/WebView pause-resume-destroy and web-aware Android Back. It is a
debug test build, not a production signed release; GPS, microphone and native
prayer scheduling are not implemented by this wrapper.

## Changes

- Mobile world uses a viewport overlay outside dashboard scroll clipping. HUD,
  joystick and jump stay inside the screen in portrait and landscape.
- Hide the overlapping mobile chat ticker. Keep explicit Sapa interaction;
  reduce the radar and peer nameplates; hide the redundant own-player nameplate.
- Mobile rendering uses DPR 1, no MSAA or dynamic shadow pass, eight simulated
  peers, and a 30fps cap. Desktop keeps its higher quality path.
- Pause simulation/rendering for hidden/offscreen worlds and open dialogs.
  Clamp elapsed time on resumption, avoiding a large physics step.
- Read audio state via a ref so muting does not destroy/reinitialize the scene.
- Correct screen-right movement using the camera's orientation; store joystick
  touch origin synchronously, avoiding stale state on rapid first movement.
- Reduce mobile presence polling to four seconds, skip hidden worlds and
  overlapping requests, abort requests on exit, and ignore disposed responses.
- Dispose geometries, materials, textures, shadow maps, renderer lists/context;
  clear scene refs and unregister input listeners on exit.
- Lock challenge answers during feedback to prevent repeated reward requests.

## Measurements

Short five-second samples on the same device; these are not long-session or
thermal benchmarks. Browser rAF counts and actual rendered-frame telemetry are
identified separately.

| Case | Result |
| --- | --- |
| Original software wrapper, Beranda | about 4 rAF frames/s |
| GPU wrapper, Beranda before web optimizations | 300 rAF callbacks / 5s (about 60/s) |
| Original software wrapper, world | about 3 rAF frames/s |
| GPU wrapper, original world | 114 rAF callbacks / 5s (about 23/s) |
| GPU wrapper, optimized world | 26.9 actual renders/s in two measured runs |
| Optimized world sample | DPR 1, eight peers; 117–178 draw calls depending on camera |

The original software-wrapper historical gfxinfo recorded 7,675 janky frames out
of 7,677 and a 500ms median. These cumulative counters are not the same sampling
window as the table and must not be presented as a fresh controlled benchmark.

## Playtests

`scripts/auditWorld3d.py 9223` passed against the isolated GPU guest session with
real CDP touch/key input and read-only canvas snapshots:

- Joystick right moved 10.6 world units along camera-right. Releasing it reduced
  horizontal velocity to approximately zero, with no continued movement.
- Mute preserved character position and increasing frame count.
- Jump became airborne (Y about 1.35), then landed (Y 0.09).
- Right-side swipe changed yaw by about -0.315 radians.
- Opening the guide stopped render counts; closing it resumed rendering.
- Leaving the world detached the old canvas and removed its telemetry function.

Additional manual/scripted tests:

- Held forward input along the bridge from spawn Z=5 to Z=39.4, near Danau
  Tilawah at Z=46. No teleport or position mutation was used.
- Proximity displayed the island action panel. Opened its challenge and answered
  the Al-Kausar continuation correctly; success feedback appeared and answer
  controls became disabled.
- Physical Android Back closed the challenge first and the world on the next
  press, returning to the map.
- Fullscreen activated, exposed its pressed state, retained a visible document
  and continued rendering (15 frames during a roughly 0.6s observation).
- Home/background paused frame counts (delta 0); explicitly resuming the Activity
  restored document visibility and rendering. Readiness was polled rather than
  assuming a fixed short Android Activity transition time.
- At 360×640 and 740×360, sampled Back, Guide and Jump controls remained within
  viewport bounds and no horizontal overflow was measured. Back/Guide were 48px
  high, Jump 64px. Native screenshots now include the rendered world.

## Follow-up: proportional island cards and text

Measured through the same GPU WebView on the ADB device:

- At the Danau Tilawah approach on the native 392×670 CSS viewport, the action
  panel changed from 360×135px to 320×117px. Its title is 13px, subtitle 11px,
  action text 12px, and both action targets remain 48px high. Redundant English
  title suffixes and wrapping button emoji were removed.
- Top HUD actions have a 36px visible surface inside a 48px hit area. The profile,
  greeting action and joystick visuals were reduced. Mobile peer labels use a
  fixed projected 112×28px scale, updated on resize, and hide outside a 3.5–18m
  range. Island signposts were scaled to 76% on mobile and long board titles fit
  within the sign texture.
- Fathah's old intro card measured 375px wide on a 392px viewport, with a 32.2px
  heading. All seven standalone games now use border-box sizing, 16px side
  clearance, a 400px width cap, 20–24px headings and 13–14px body text. Toasts
  wrap within the viewport.
- On 360×640, all seven intro cards measured 328px wide, 123–201px high; on
  740×296, they measured 400px wide, 123–181px high. All 14 game/viewport cases
  started through CDP touch input. Assertions passed for visible HUD/card bounds,
  no horizontal overflow, and no intersecting HUD rectangles during gameplay.
- The first pass exposed small score/prompt overlaps in Sukun and Mad. Letter
  prompts now occupy a separate row below 480px width; the final 14-case run
  includes this correction. These are WebView viewport simulations on the real
  device, not physical device rotation tests.
- The world movement regression still passed: joystick release, jump/landing,
  camera swipe, mute preserving the scene, dialog pause/resume and exit cleanup.
  That run sampled 29.6 actual renders/s over five seconds; it is a short sample,
  not a sustained thermal or battery benchmark.
- The world action panel stayed within bounds at 360×640 and 740×360, with both
  buttons still 48px high and no horizontal overflow. The revised Danau challenge
  measured 360×413px in portrait. In 740×360 landscape it used a 360×328px
  scrolling container (412px content height), preserving access to its content.
  A touch on answer A produced correct feedback and disabled the answer buttons.
  Question text remains 16px and Arabic choices 14px to preserve readability.
- Review artifacts are saved locally under `artifacts/android/`:
  `island-scale-after.png`, `challenge-scale-after.png` and
  `game-scale-metrics.json` (this generated artifact directory is gitignored).

## Limits

Only the Danau Tilawah world challenge was completed in this pass. This does not
certify all ten islands' scoring, collision cases, multiplayer authenticity,
authenticated accounts, adzan/background notifications, or extended battery and
memory behavior. Mobile visuals intentionally trade antialiasing and dynamic
shadows for smoother rendering on the Mi A1.

References: Android hardware acceleration documentation and Three.js renderer
documentation were checked before selecting native and resource-lifecycle fixes:

- https://developer.android.com/develop/ui/views/graphics/hardware-accel
- https://threejs.org/docs/pages/WebGLRenderer.html
