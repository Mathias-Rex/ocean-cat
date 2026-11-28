# SS Northstar Ocean Liner Study

A mid-sized, fictional early-1900s passenger liner with a silhouette inspired by
classic four-funnel Atlantic steamships. It is an original stylized model, not an
exact replica of the Titanic.

## Run the demo

From this directory:

```sh
npm install
npm run dev
```

Drag the scene to orbit the ship, use the mouse wheel to zoom, press Space or the
button to pause/resume the water and ship motion, and adjust motion speed with the
slider.

## Model files

- Editable Blender scene and game-ready GLB: `../../assets/ocean-liner.blend` and
  `../../assets/ocean-liner.glb`
- Reproducible Blender model script: `../../assets/scripts/create_ocean_liner.py`

The study imports the source GLB through Vite, so it displays the same model version
without duplicating the exported file.
