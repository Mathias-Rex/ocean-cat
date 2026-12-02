# Gray Reef Shark Study (realistic variant)

A more realistic version of the reef shark, shown in a Phaser 3 scene that renders
the GLB with Three.js. The original stylized shark (`assets/reef-shark.*`,
`assets/scripts/create_reef_shark.py`, `study/shark-reef/`) is unchanged, and the
game still uses it.

The new model has:
- a denser body mesh;
- soft vertex-colour countershading: bronze-grey back, wavy pale belly line, light mottling;
- falcate (sickle-shaped) fins with dark tips and the grey reef shark's black caudal margin;
- five gill slits per side, nostrils and a darker eye with a slimmer socket.

The rig, bone names, axes (nose +X) and the `Shark Swim - jaw and tail` clip
(including the bite and nictitating membrane) match the original, so the game can
swap the model by changing the `shark` import in `game/src/assets.js`.

## Run the demo

```sh
npm install
npm run dev
```

Drag to orbit, use the mouse wheel to zoom, press Space or the play button to
pause/resume, and use the slider to change the animation speed.

## Model files

- Generator: `../../assets/scripts/create_gray_reef_shark.py`
- Outputs: `../../assets/gray-reef-shark.blend` and `../../assets/gray-reef-shark.glb`
  (the study imports this GLB through Vite)

From the repository root:

```sh
blender --background --python assets/scripts/create_gray_reef_shark.py
```
