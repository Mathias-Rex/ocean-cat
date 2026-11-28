import { DECORATION, MODEL_SPECS, PIXELS_PER_METER, WORLD } from "../config/tuning.js";

/**
 * Free seabed stretches left and right of the boat, where decorations may stand.
 * @returns {{start: number, end: number}[]}
 */
export function freeSegments(boatX) {
  const left = { start: DECORATION.horizontalPadding, end: boatX - DECORATION.boatClearance };
  const right = { start: boatX + DECORATION.boatClearance, end: WORLD.width - DECORATION.horizontalPadding };
  return [left, right].filter((segment) => segment.end - segment.start > 0);
}

/** Width a decoration may cover on screen, including its random spin around the vertical axis. */
export function footprintHalfWidth(kind, scale) {
  return (MODEL_SPECS[kind].meters * PIXELS_PER_METER * scale * DECORATION.footprintFactor) / 2;
}

/**
 * Places seabed decorations in planes parallel to the play plane, never in it: `layersPerSide` planes in
 * front (z > 0, covering) and as many behind (z < 0), `layerSpacing` apart. Each row is cut into equal
 * slots across the free segments with one decoration per slot, so neighbours in a row cannot overlap.
 *
 * @param {{ boatX: number, random?: () => number }} options
 * @returns {{kind: string, x: number, renderZ: number, scale: number, rotationY: number}[]}
 */
export function layoutDecorations({ boatX, random = Math.random }) {
  const segments = freeSegments(boatX);
  const totalWidth = segments.reduce((sum, segment) => sum + segment.end - segment.start, 0);
  const placements = [];
  for (const side of [-1, 1]) {
    for (let level = 1; level <= DECORATION.layersPerSide; level += 1) {
      const renderZ = side * level * DECORATION.layerSpacing;
      let remaining = DECORATION.itemsPerLayer;
      segments.forEach((segment, index) => {
        const width = segment.end - segment.start;
        // The last segment takes the rounding remainder so every row has exactly itemsPerLayer items.
        const count =
          index === segments.length - 1 ? remaining : Math.round((DECORATION.itemsPerLayer * width) / totalWidth);
        remaining -= count;
        const slotWidth = width / Math.max(1, count);
        for (let slot = 0; slot < count; slot += 1) {
          const kind = DECORATION.kinds[Math.floor(random() * DECORATION.kinds.length)];
          const scalePercent =
            DECORATION.minScalePercent + random() * (DECORATION.maxScalePercent - DECORATION.minScalePercent);
          let scale = scalePercent / 100;
          // Shrink an item that would not fit its slot, so the no-overlap guarantee always holds.
          const maxHalf = (slotWidth - DECORATION.rowGap) / 2;
          const half = footprintHalfWidth(kind, scale);
          if (half > maxHalf) scale *= maxHalf / half;
          const halfWidth = footprintHalfWidth(kind, scale);
          const free = Math.max(0, slotWidth - DECORATION.rowGap - halfWidth * 2);
          const x = segment.start + slot * slotWidth + DECORATION.rowGap / 2 + halfWidth + random() * free;
          placements.push({ kind, x, renderZ, scale, rotationY: random() * Math.PI * 2 });
        }
      });
    }
  }
  return placements;
}
