# Editable card-game sources

These are upstream editable sources retained from the authorized v18/v19/v21/v7/v8 archives, not additional browser builds or production APKs. Original Brightoria/Bri identifiers remain in upstream source files for provenance. Published pages are adapted to Cahaya Tahfidz/Lumi by `scripts/importBrightoriaCards.py`.

- `threejs-v18/`: the seven Three.js game sources and upstream assembler.
- `threejs-v19/`: the nine latest Three.js game sources and upstream assembler.
- `web-v7/`: shared web UI, three Phaser games and the Three.js runner.
- `godot-lembah-kartu/`, `pyxel/`, `gdevelop-pabrik-kartu/`: engine projects from v7.

The clean v18 archive embeds its engine/font assets in exported HTML; it does not include a standalone vendor directory for the upstream assembler. Our importer reads those HTML exports and deduplicates the assets into `public/games/brightoria/shared/`. Native projects require their respective engines and export steps; do not serve this source folder as a web-game catalog.

- `threejs-v21/`: nine latest game sources, byte-identical across the v21 and v8 ZIPs.
- `full-source-v8/`: upstream README and vendor provenance; engine/font content is already deduplicated in public shared assets. v8 contains no replacement legacy 2D/native exports, so v7 projects remain. The upstream assembler references author-specific absolute paths; production imports the supplied HTML instead of executing it.
