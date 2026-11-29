# Mobile audit — 28 November 2026

Device: Mi A1, Android 14, ADB `43f2a2750704`, package `com.cahayatahfidz.audit`.
The audit wrapper opens the production website. Tests use WebView DevTools, real
CDP touch events for the share preference, screenshots, and package inspection.

## Changes in this pass

- Sharing is hidden by default. One persistent preference covers page actions,
  shared `CardShareButton` controls, and the desktop dock. Changing it updates
  mounted cards immediately and synchronizes between browser tabs.
- The standalone share row is removed from learning/dashboard routes. Account
  settings retain a visible show/hide control on mobile and desktop.
- The account action progressively enhances to the upstream Sakuga secondary
  button. It loads locally, retains the MIT license, uses a native button when
  reduced motion is requested or loading fails, and has a 48px minimum height.
  Screenshots of hit/settle states were inspected; the border/shadow were then
  reduced to fit Cahaya Tahfiz cards. This is a limited integration, not a
  replacement of the app's controls or navigation.
- Prayer reminder schedules regenerate on the first check of a new local day.
- Rounding prayer minutes now carries into the following hour correctly.
- Prayer reminder banners identify salat and link to the salat schedule. Murojaah
  reminders retain their existing destination.

## Observed checks

- Six main guest routes sampled at 392×670, 360×640, and 740×360, at top, middle,
  and end of the main scroller: no page/main horizontal overflow; no sampled
  fully visible main-content buttons intersected the bottom navigation.
- Real touch on the account share control toggled the persisted preference from
  hidden to shown and back. Card share controls were absent when hidden.
- Reduced-motion emulation rendered the native fallback, still actionable.
- Eleven learning subroutes were sampled for layout: Dengar, Latihan, Ziyadah
  configuration, Murojaah, Hafalan, Iqra, Tajwid, Tilawah, Bahasa, Tafsir and Asbab.
  Murojaah, Hafalan and Iqra were rechecked after lazy loading completed.
  No sampled route had horizontal overflow. This does not verify microphone,
  playback, scoring or every exercise. Landscape main content retained 116px of
  scrolling height on the measured 740×360 layout.
- Controlled prayer schedule, set ten minutes ahead of the device's current
  minute, triggered a foreground preparation banner through the watcher wake
  check. Its action opened `#/ibadah`. Test storage was restored afterwards.
- Stale-date schedule regeneration passed a direct service assertion. All 2,190
  generated prayer times across a year had valid HH:MM values. This validates
  storage/format behavior, not religious authority or astronomical accuracy.
- TypeScript, production build, and whitespace checks passed.

## Remaining coverage and Android limitations

This is a sampled guest audit, not certification of every authenticated workflow,
payment, audio recording, game challenge, font scaling, or screen reader flow.
CDP width/orientation changes are emulation on the connected Android WebView.
The initial capture of a lazily loaded page can precede its completed rendering;
readiness was checked again when a control was initially absent.

The installed audit APK requests INTERNET only. WebView exposes geolocation and
vibration, but has no browser Notification API or Android notification bridge.
Real GPS access and OS notifications while the app is closed were not proven.
Those require the Cahaya Tahfiz native wrapper source, location/notification
permissions, a native scheduler, and installation/testing of that rebuilt APK.
The current Adzan option uses speech fallback; a recorded full adzan was not
verified. Foreground success must not be described as background success.

## References

- https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- https://github.com/cjwirth/awesome-ios-ui
- https://github.com/finktheartist/sakuga-vfx (vendored secondary button)

Production version for this pass: `ab8a427a-7803-4222-93af-873c11d93ae7`.

## Follow-up: 3D game audit

Production version: `739a32a1-d678-416e-83ff-ddd7e0c494c8`.

Patched the 3D world's 40px HUD controls to 48px and added accessible names and
state. Fullscreen state now follows `fullscreenchange`; rejected requests no
longer leave a false fullscreen layout. The imported player requests fullscreen
in the app instead of opening a new window, with visible feedback when the
wrapper rejects that request. Player and guide/chat/challenge dialogs use portals
outside the dashboard scroller; the player iframe has a bounded independent
container. Dialog content scrolls within viewport-safe bounds.

The joystick touch layer was above the chat controls and could intercept taps.
It now sits below controls. Chat send/close/quick replies have 48px targets,
manual input has a visible accessible label, and opening chat no longer opens
the keyboard automatically. Quick replies close the dialog after selection.
The nearby-land panel is width-constrained and separated from lower controls.
Returning from a mini-game retains the previously selected hub tab.

Observed on ADB:

- Lobi Pulau Hijaiyah loaded seven game tiles.
- Taman Fathah, Pulau Kasrah, Langit Dhammah, Gua Sukun & Tanwin, Kebun Syaddah,
  Lintasan Mad, and Kota Al all loaded with renderer `webgl` and transitioned
  from `title` to `playing` after touch. No runtime exceptions were reported in
  that pass. Returning from every sampled game restored `Arena Game`.
- Real CDP touches opened both world guide and chat. After portalling, the guide
  and chat had BODY as parent, full viewport bounds, and reachable close buttons.
- The wrapper rejected fullscreen, and the player displayed its fallback notice.
- Some initial ADB/CDP screenshots omitted WebGL content. The iframe document was
  observed `hidden`; waking/foregrounding restored animation. Direct frame capture
  from the rendered WebGL canvas showed the island and character. Native composed
  screenshots still did not consistently include the WebGL layer, so native
  screenshot appearance is not treated as visual certification of every game.
- A final visible Fathah run reported `playing`, 193 draw calls, 60,360 triangles,
  an intact context and GL error 0. A read-only `__info()` snapshot was added to
  Fathah for inspecting renderer state on the device.

These are launch, layout and basic interaction checks; completing/scoring every
challenge, multiplayer synchronization and end-to-end audio remain outside this
pass. The native notification/location limitations above remain unresolved.
