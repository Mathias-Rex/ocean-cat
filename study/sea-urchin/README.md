# Tengeri sün — asset study

Tengerfenéken ülő ellenség: nekiúszva fél életet veszít a macska. Shape key-es, körbefutó tüskehullám animáció. 0.25× macska.

## Run the demo

From this directory:

```sh
npm install
npm run dev
```

- Drag to orbit, mouse wheel to zoom, "Nézet visszaállítása" resets the camera.
- Chips toggle the turntable, the meter grid, the bounding box, a translucent
  1.1 m cat-length capsule for scale, and wireframe rendering.
- The animation deck plays the GLB clips: play/pause (Space), clip select, speed.
- The side panel shows game-scale dimensions, triangle/mesh counts and materials.

## Model files

- Editable Blender scene and runtime GLB: `../../assets/sea-urchin.blend` and
  `../../assets/sea-urchin.glb`
- Reproducible Blender script: `../../assets/scripts/create_sea_urchin.py`

The study imports the source GLB through Vite (`src/asset.js`) and scales it so its
longest side is 0.275 m, the game-scale size also used in
`study/all-assets/src/assets.js`. Regenerate the model with the script above
(for example `blender --background --python assets/scripts/create_sea_urchin.py` from the
repository root) and reload the study; no copy needs updating.
