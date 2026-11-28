# Reef Shark Animation Study

A stylized reef shark with an armature-driven jaw and tail swim cycle.

## Run the demo

From this directory:

```sh
npm install
npm run dev
```

Drag to orbit the shark, use the mouse wheel to zoom, press Space or the play button to
pause/resume, and use the slider to change the jaw-and-tail animation speed.

## Model files

- Editable Blender scene and animated GLB: `../../assets/reef-shark.blend` and
  `../../assets/reef-shark.glb`
- Reproducible Blender model/rig script: `../../assets/scripts/create_reef_shark.py`

The study imports the same GLB through Vite. Its `Shark Swim - jaw and tail` clip
cycles between a closed and open jaw while the caudal fin swishes side to side.
The eyes are rigged (`Eye.L/R` bones): they counter the head sway, lock forward
before the bite and roll back while the nictitating membrane (`Lid.L/R`) covers
them at full gape. Both jaws carry a serrated functional tooth row, a folded
reserve row, gums, tongue and throat.
