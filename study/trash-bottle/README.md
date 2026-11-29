# Műanyag palack — asset study

A víz tetején lebegő műanyag palack címkével és kupakkal (10 coin). 0.25× macska.

## Run the demo

From this directory:

```sh
npm install
npm run dev
```

- Drag to orbit, mouse wheel to zoom, "Nézet visszaállítása" resets the camera.
- Chips toggle the turntable, the meter grid, the bounding box, a translucent
  1.1 m cat-length capsule for scale, and wireframe rendering.
- Space toggles the turntable. The model has no animation clips.
- The side panel shows game-scale dimensions, triangle/mesh counts and materials.

## Model files

- Editable Blender scene and runtime GLB: `../../assets/trash-bottle.blend` and
  `../../assets/trash-bottle.glb`
- Reproducible Blender script: `../../assets/scripts/create_trash_items.py`

The study imports the source GLB through Vite (`src/asset.js`) and scales it so its
longest side is 0.275 m, the game-scale size also used in
`study/all-assets/src/assets.js`. Regenerate the model with the script above
(for example `blender --background --python assets/scripts/create_trash_items.py` from the
repository root) and reload the study; no copy needs updating.
