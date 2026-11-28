# All Assets Scale Study

One shared Phaser 3 + Three.js scene that shows every game asset together, in a common
world where 1 unit = 1 meter and y = 0 is the water surface. Its purpose is to make the
size relationships between assets (ship, cat, enemies, trash, …) visible and easy to tune.

## Run the demo

From this directory:

```sh
npm install
npm run dev
```

- Drag to orbit, mouse wheel to zoom.
- Click an asset card to fly the camera to it; "Összes asset" frames everything.
- Toggle the meter grid (1 m lines, brighter every 5 m), the water surface, bounding
  boxes, and motion (Space).
- Each card shows the asset's final size in meters and its looping animation clip.

## Adding an asset

Append one entry to `src/assets.js`:

```js
{
  id: "sea-urchin",
  name: "Tengeri sün",
  category: "Ellenség",
  file: "assets/sea-urchin.glb",              // repository-relative GLB path
  size: { axis: "longest", meters: 0.4 },     // target game-scale size
  position: [6, -8, 2],                       // meters; y = 0 is the water surface
  anchor: "center",                           // or "bottom" (default)
  animation: true,                            // first clip, or a clip name
}
```

GLBs under `assets/*.glb` and `study/*/*.glb` are discovered automatically with
`import.meta.glob`, so an entry whose file has not been exported yet does not break the
build; its card shows "még nincs exportálva" instead.

## Current scale assumptions

These are game-scale values (not real-world ratios) and can be changed in `src/assets.js`:

| Asset | File | Target size |
| --- | --- | --- |
| SS Northstar óceánjáró | `assets/ocean-liner.glb` | 32 m long |
| Marmalade, úszó macska (rigged) | `study/cat-anim/cat-swim-rigged.glb` | 1.1 m longest side |
| Zátonycápa | `assets/reef-shark.glb` | 2.6 m longest side |

The study references the source GLBs directly, so it always shows the latest exports.
