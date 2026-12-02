# Storybook Cat Study ("Marmalade", animated-film style)

A polished, deliberately non-realistic remake of the game's swimming cat, rendered
in a Phaser 3 scene with Three.js. It keeps the original design:
- ginger tabby with cream muzzle, chest and belly;
- jade eyes;
- outstretched paddling legs and the same paddle motion;
- a spherical aquarium on the head.

On top of that, it adds:
- one soft, rounded body mesh with vertex-colour tabby stripes and a forehead "M";
- big glossy eyes with double catchlights, eyelids and a lash line;
- scalloped cheek and chest fluff, cupped ears with rosy insides and a head curl;
- a fluffy brush-tipped tail, pink toe beans and tiny claws;
- an aquarium with a brass collar with rivets, a waterline, pastel pebbles and bubbles.

The original cat (`assets/swimming-cat.*`, `assets/cat-swim-rigged.glb`,
`study/cat-anim/`) is unchanged, and the game still uses it.

## Animation

The clip is `Swim Loop`, 60 frames = 2 s at 30 fps. It contains:
- two paddle cycles using the original leg motion (about 15% livelier);
- a body bob;
- a tail wave over three tail bones;
- one blink (`Lid.L/R` bones);
- an ear twitch on each side (`Ear.L/R` bones).

## Run the demo

```sh
npm install
npm run dev
```

## Model provenance and regeneration

- Generator: `assets/scripts/create_storybook_cat.py` (Blender 4.2+, tested with 5.3).
- Outputs: `assets/storybook-cat.blend` and `assets/storybook-cat.glb`;
  `storybook-cat.glb` in this folder is a copy.

From the repository root:

```sh
blender --background --factory-startup --python assets/scripts/create_storybook_cat.py
cp assets/storybook-cat.glb study/storybook-cat/
```

The axes match the original cat (head toward -Y in Blender / +Z in glTF), so the
game can switch to it by changing the `cat` import in `game/src/assets.js`.
