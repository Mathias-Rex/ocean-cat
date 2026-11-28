# Production game

The production Phaser and Three.js game is developed in this directory. The GitHub Pages workflow expects a `package.json` with a `build` script here; the build must produce this directory's `dist/` output. Vite's base path is supplied by the deployment workflow for GitHub Pages.

Use [`../study/`](../study/) for prototypes and technical investigations. Reuse study work selectively when implementing production features; keep the studies intact as references.

## Current playable slice

The first production slice implements one continuous 3-by-2-screen ocean area. The swimmer cat, boat, trash, sharks, sea urchins, spear shots, bubbles, and environment are represented by Phaser GameObjects; Three.js renders their models and the shared world. The area has six collectible objects and ends after the player sells all collected trash at the boat. This content is a compact starting area because the specification does not yet define multiple area layouts or per-area trash counts.

Start from the main menu. Use arrows or WASD to swim, hold E for two seconds beside an item, and press Space to fire after buying the spear. The boat opens the shop and pauses the world while oxygen refills. F2 toggles debug mode (collision outlines plus infinite oxygen and lives); it starts enabled under `npm run dev` and disabled in the built game. The bought harpoon and fired spear use their GLB assets; the test diver-cat model is not loaded.

The project uses Phaser 3.90, Three.js 0.179, and Vite 6.4. Run `npm install` and `npm run dev` from this directory with Node.js installed. The build command is `npm run build`; Vite accepts the Pages base path passed by the deployment workflow.

Each new run randomly scatters seabed rock and coral reef models across the full ocean floor. The decorations use front/back Three.js depth layers while remaining outside gameplay collision.

## Scripts and documentation

- `npm run lint`, `npm run format` / `npm run format:check`, `npm test` (Vitest, `tests/`), `npm run build`.
- Every change since the architecture review is documented per topic, with code samples, in [`../docs/changes/`](../docs/changes/README.md); remaining work is in `15-remaining-work.md`.
- User-facing text lives in `src/i18n/hu.js`.

## Rendering and scale

- Every model is sized from the meter values of `study/all-assets` (`MODEL_SPECS` in `src/config/tuning.js`) at `PIXELS_PER_METER` (120). Static models are merged per material at first use to keep draw calls low.
- A narrow perspective camera shows the z = 0 play plane at exactly 720 px tall; the procedural seabed and water surface (`src/world/OceanEnvironment.js`) recede along -Z and fade into the water colour, which darkens with the diver's depth.
- Swimmers (cat, shark, harpoon, spear) use `SwimOrientation`: they turn toward their heading around the screen normal and roll around their long axis so the belly stays down. Hitboxes turn with them (rotated-ellipse overlap in `CollisionSystem`).
- Seabed decorations fill two planes in front of and two behind the play plane (none in it), one per equal slot in each row; front ones fade while a playable object is behind them.
- `src/assets.js` loads the rigged cat from `assets/cat-swim-rigged.glb`, a copy of `study/cat-anim/cat-swim-rigged.glb`; re-copy it after rebuilding the rig.
