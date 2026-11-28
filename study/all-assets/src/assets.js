// Asset registry for the all-assets scale study.
//
// Add a new model by appending one entry to ASSETS. Every model is scaled so
// that its bounding box along `size.axis` equals `size.meters` in the shared
// world (1 world unit = 1 meter), which keeps the size relationships between
// assets explicit and editable in one place.
//
// GLB files are discovered with import.meta.glob, so an entry whose file has not
// been exported yet does not break the build; its card shows a "missing" state.
//
// Fields:
//   id         stable kebab-case key
//   name       display name in the UI
//   category   free-form group label (e.g. "Jármű", "Karakter", "Ellenség", "Szemét")
//   file       GLB path relative to the repository root
//   size       { axis: "x" | "y" | "z" | "longest", meters } — target game-scale size
//   position   [x, y, z] in meters; y = 0 is the water surface. The model's
//              bounding-box bottom is placed at y unless `anchor` is "center".
//   anchor     "bottom" (default) or "center" — which point of the bounds sits at `position`
//   rotationY  radians, applied after scaling
//   animation  optional clip name to loop; true plays the first clip
//   bob        optional { amplitude, speed } idle float motion
//   note       short description shown on the card

const GLB_URLS = {
  ...import.meta.glob("../../../assets/*.glb", { query: "?url", import: "default", eager: true }),
  ...import.meta.glob("../../*/*.glb", { query: "?url", import: "default", eager: true }),
};

export function resolveAssetUrl(file) {
  const repoKey = `../../../${file}`;
  if (GLB_URLS[repoKey]) return GLB_URLS[repoKey];
  const studyKey = file.startsWith("study/") ? `../../${file.slice("study/".length)}` : null;
  return studyKey ? GLB_URLS[studyKey] ?? null : null;
}

export const ASSETS = [
  {
    id: "ocean-liner",
    name: "SS Northstar",
    category: "Jármű",
    file: "assets/ocean-liner.glb",
    size: { axis: "x", meters: 4.16 }, // 1.3x the earlier 3.2 m
    position: [0, 0, 0],
    rotationY: 0,
    bob: { amplitude: 0.05, speed: 1.1 },
    note: "A felszínen lebegő óceánjáró, innen ugrik vízbe a macska.",
  },
  {
    id: "swimming-cat",
    name: "Marmalade",
    category: "Karakter",
    file: "study/cat-anim/cat-swim-rigged.glb",
    size: { axis: "longest", meters: 1.1 },
    position: [0, -0.9, 1.4],
    anchor: "center",
    rotationY: -Math.PI / 2,
    animation: true,
    bob: { amplitude: 0.08, speed: 1.6 },
    note: "Úszó, akváriumsisakos cirmos macska (rigelt, Swim Loop animáció).",
  },
  {
    id: "reef-shark",
    name: "Zátonycápa",
    category: "Ellenség",
    file: "assets/reef-shark.glb",
    size: { axis: "longest", meters: 2.6 },
    position: [-2, -1.6, 1.9],
    anchor: "center",
    rotationY: Math.PI / 2,
    animation: true,
    bob: { amplitude: 0.12, speed: 0.9 },
    note: "Ellenség: állkapocs- és farokmozgásos úszó animáció.",
  },
  {
    id: "sea-urchin",
    name: "Tengeri sün",
    category: "Ellenség",
    file: "assets/sea-urchin.glb",
    size: { axis: "longest", meters: 0.275 }, // 0.25x cat
    position: [-0.4, -2.2, 1.6],
    rotationY: 0,
    animation: true,
    note: "Ellenség a tengerfenéken: nekiúszva fél életet veszít a macska. Hullámzó tüskék. 0.25× macska.",
  },
  {
    id: "trash-bottle",
    name: "Műanyag palack",
    category: "Szemét",
    file: "assets/trash-bottle.glb",
    size: { axis: "longest", meters: 0.275 }, // 0.25x cat
    position: [0.9, 0, 1.0],
    anchor: "center",
    rotationY: 0.4,
    bob: { amplitude: 0.03, speed: 1.4 },
    note: "A víz tetején lebegő palack (10 coin). 0.25× macska.",
  },
  {
    id: "trash-laptop",
    name: "Hulladék laptop",
    category: "Szemét",
    file: "assets/trash-laptop.glb",
    size: { axis: "longest", meters: 0.363 }, // 0.33x cat
    position: [1.0, -0.9, 1.5],
    anchor: "center",
    rotationY: -0.5,
    note: "Repedt kijelzős, rozsdás, kagylós laptop (35 coin). 0.33× macska.",
  },
  {
    id: "trash-can",
    name: "Meow Cola doboz",
    category: "Szemét",
    file: "assets/trash-can.glb",
    size: { axis: "longest", meters: 0.165 }, // 0.15x cat
    position: [0.5, -0.9, 0.9],
    anchor: "center",
    rotationY: 0.8,
    bob: { amplitude: 0.02, speed: 1.1 },
    note: "Horpadt fém üdítős doboz „Meow Cola” felirattal (10 coin). 0.15× macska.",
  },
  {
    id: "trash-net",
    name: "Halászháló",
    category: "Szemét",
    file: "assets/trash-net.glb",
    size: { axis: "longest", meters: 0.726 }, // 0.66x cat
    position: [1.9, -1.0, 1.5],
    anchor: "center",
    rotationY: 0.3,
    bob: { amplitude: 0.04, speed: 0.7 },
    note: "Gubancos háló bójákkal és hínárral (15 coin + tartalom). 0.66× macska.",
  },
];
