# Rusty Aquarium Cat Study ("Rozsdás")

A self-contained Phaser 3 scene that uses Three.js to show the more realistic variant
of the diver cat: red-brown patched coat with darker tabby ticking, white belly, chest,
muzzle and socks, and a spherical aquarium (with water, a goldfish and bubbles) around
the head. The legs hang straight down at 90° to the body and paddle like a swimming
cat (doggy paddle: the front paws reach forward-up toward the chin and pull down and back, the hind legs kick back and tuck forward, the chest rides high and the tail steers), instead of being stretched out like a prone human swimmer.

This is a separate model. The original game cat (`assets/swimming-cat.*`,
`assets/cat-swim-rigged.glb`, `study/cat-anim/`) is unchanged, and the game still
uses the original.

Phaser owns the scene lifecycle and update loop; Three.js renders into the single
visible canvas from the Phaser scene's `update` method.

## Run the demo

```sh
npm install
npm run dev
```

Drag to orbit, use the mouse wheel to zoom, press Space or the play button to
pause/resume, and change the swim tempo with the slider.

## Model provenance and regeneration

- Generator: `assets/scripts/create_rusty_aquarium_cat.py` (Blender 4.2+, tested with
  5.3, no Blender MCP needed).
- Outputs: `assets/rusty-aquarium-cat.blend` (editable) and
  `assets/rusty-aquarium-cat.glb` (rigged, 19 bones, `Swim Loop` clip, 40 frames = 1.33 s at 30 fps).
- `rusty-aquarium-cat.glb` in this folder is a copy of the asset export.

From the repository root:

```sh
blender --background --factory-startup --python assets/scripts/create_rusty_aquarium_cat.py
cp assets/rusty-aquarium-cat.glb study/rusty-aquarium-cat/
```

The body is a single metaball-built mesh coloured with vertex colours (`COLOR_0`);
the eyes, ears, nose, whiskers and aquarium are rigid meshes bound to the `Head` bone.
The axes match the original cat (head toward -Y in Blender / +Z in glTF), so the game
can switch to it by changing the `cat` import in `game/src/assets.js`.
