# Header and game access follow-up

Tested on the connected Mi A1, Android 14, GPU audit package.
Deployed version: `687d9ea8-5da7-4315-8a8b-1a62e31529dc`.

The phone header now has one permanent row: brand/back, page title, and Menu.
Calendar, authentication and child/parent actions are in the expandable panel.
The title and Menu use 14px text; the subtitle is 11px. Header height measured
64.7px at 320, 360, 392 and 740px widths. Open/close controls passed, and selecting
Calendar closed the panel. Game navigation captions use 12px, with shorter phone
labels. The arena banner is smaller and its decorative controller is hidden on
phones.

Only the app's own modal actions dismiss the disclosure automatically. Clerk's
anchored user-menu trigger retains its visible anchor while opening its popup.

Games selected inside the hosted lobby now request the app's player through a
message bridge. The receiver checks the sender window, origin and a fixed game
path allowlist. It does not accept arbitrary URLs. Standalone browser lobbies
retain their same-origin iframe player and CSP.

This removes the nested game frame and duplicate toolbar from the app route,
avoiding the lobby frame policy responsible for blocked document navigation.
The app player has one 56px toolbar with a Back icon, 14px title and 14px fullscreen
action. The native game viewport increased from 392×554 to 392×614.

All seven lobby selections were tested through real CDP touch input in Android.
Each loaded as a direct app iframe with no nested iframe, and transitioned to
`playing` after touch: Fathah, Kasrah, Dhammah, Sukun/Tanwin, Syaddah, Mad and Kota
Al. Native Back returned to the arena after each game. Raw rows in
`artifacts/android/header-bridge-audit.json` record the initial `title` phase;
the test asserted `playing` after that snapshot for every row before completing.
No blocked game document was observed on this current route. Older open sessions
can retain an earlier lobby policy; update checks now run on foreground return
without the former five-minute throttle.

TypeScript, production build, whitespace and SW cache-isolation checks passed.
This is a guest Android audit, not certification of other devices, every game
scoring path, or authenticated workflows.
