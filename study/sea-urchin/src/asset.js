// The exact GLB shown by this study, imported through Vite so the study always
// matches the current export in the repository asset tree.
import modelUrl from "../../../assets/sea-urchin.glb?url";

// Game-scale length of the cat (study/all-assets/src/assets.js), used for the scale ghost.
export const CAT_LENGTH = 1.1;

export const ASSET = {
  slug: "sea-urchin",
  name: "Tengeri sün",
  category: "Ellenség",
  file: "assets/sea-urchin.glb",
  url: modelUrl,
  // Longest bounding-box side in meters at game scale.
  meters: 0.275,
  // "bottom": rests on the seabed; "center": floats/drifts above it.
  anchor: "bottom",
};
