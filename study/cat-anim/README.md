# Swimming Cat Animation Study

A self-contained Phaser 3 scene that uses Three.js to render the rigged swimming cat.
Phaser owns the scene lifecycle and update loop; Three.js uses a single visible canvas
and renders from the Phaser scene's `update` method.
The model starts turned 90 degrees around its vertical axis so the game camera sees
the cat in profile.

## Run the demo

From this directory:

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Drag the scene to orbit the camera, use the mouse
wheel to zoom, press Space or the play button to pause/resume, and adjust swim speed
with the slider.

## Rebuild the rigged model

Open the repository's unrigged source scene in Blender, then run `build_rig.py` from
Blender's Text Editor. The script can also be run in background mode:

```sh
blender --background ../../assets/swimming-cat.blend --python build_rig.py
```

It creates `cat-swim-rigged.blend` and `cat-swim-rigged.glb` in this folder. The GLB
contains the armature and the looping `Swim Loop` animation used by the demo.

The base model remains unchanged in `assets/`.
