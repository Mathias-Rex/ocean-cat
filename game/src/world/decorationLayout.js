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

/** Weighted random pick among the kinds allowed in a plane (cliffs stay out of the front planes). */
/** Upper scale limit for a kind in a plane: the global maximum, capped for front planes and per kind. */
export function maxScalePercent(kind, inFront) {
  const entry = DECORATION.kinds.find((item) => item.kind === kind);
  const limits = [DECORATION.maxScalePercent, entry?.maxScalePercent ?? Infinity];
  if (inFront) limits.push(DECORATION.frontMaxScalePercent);
  return Math.min(...limits);
}

/**
 * All decoration planes (back ones first) with their z and minimum scale. There is never a plane at z = 0.
 * @returns {{level: number, renderZ: number, minPercent: number}[]}
 */
export function decorationPlanes() {
  const planes = [];
  const add = (level) =>
    planes.push({
      level,
      renderZ: level * DECORATION.layerSpacing,
      minPercent: DECORATION.layerMinScalePercent[level] ?? DECORATION.minScalePercent,
      shade: DECORATION.layerShade[level] ?? 1,
    });
  for (let level = 1; level <= DECORATION.backLayers; level += 1) add(-level);
  for (let level = 1; level <= DECORATION.frontLayers; level += 1) add(level);
  return planes;
}

export function pickKind(random, inFront) {
  const allowed = DECORATION.kinds.filter((entry) => !(inFront && entry.backOnly));
  const total = allowed.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = random() * total;
  for (const entry of allowed) {
    roll -= entry.weight;
    if (roll < 0) return entry.kind;
  }
  return allowed[allowed.length - 1].kind;
}

const FIT_ATTEMPTS = 6;

/**
 * Picks a random decoration that fits into `space` px. Near the end of a segment a large pick may not fit,
 * so it retries a few times (smaller kinds fill the tail of the row) before giving up.
 */
function pickFittingItem(random, inFront, space, minPercent = DECORATION.minScalePercent) {
  for (let attempt = 0; attempt < FIT_ATTEMPTS; attempt += 1) {
    const kind = pickKind(random, inFront);
    // A kind capped below the plane's minimum (the cliff) is used at its cap.
    const maxPercent = Math.max(minPercent, maxScalePercent(kind, inFront));
    const scalePercent = minPercent + random() ** DECORATION.scaleBias * (maxPercent - minPercent);
    const scale = scalePercent / 100;
    const halfWidth = footprintHalfWidth(kind, scale);
    if (halfWidth * 2 <= space) return { kind, scale, halfWidth };
  }
  return null;
}

/**
 * Places seabed decorations in planes parallel to the play plane, never in it: `frontLayers` planes in
 * front (z > 0, covering) and `backLayers` planes behind (z < 0), `layerSpacing` apart.
 *
 * Each row is packed from left to right inside every free segment: the next item starts after the previous
 * item's footprint plus a random gap in [rowGap, maxRowGap]. Neighbours in a row therefore never overlap,
 * and the row is as dense as the gaps allow.
 *
 * @param {{ boatX: number, random?: () => number }} options
 * @returns {{kind: string, x: number, renderZ: number, scale: number, rotationY: number}[]}
 */
export function layoutDecorations({ boatX, random = Math.random }) {
  const placements = [];
  const gapRange = DECORATION.maxRowGap - DECORATION.rowGap;
  for (const { renderZ, minPercent, shade } of decorationPlanes()) {
    for (const segment of freeSegments(boatX)) {
      // A random start offset keeps the rows of different planes from lining up.
      let cursor = segment.start + random() * DECORATION.maxRowGap;
      for (;;) {
        const item = pickFittingItem(random, renderZ > 0, segment.end - cursor, minPercent);
        if (!item) break;
        const x = cursor + item.halfWidth;
        placements.push({ kind: item.kind, x, renderZ, scale: item.scale, rotationY: random() * Math.PI * 2, shade });
        cursor = x + item.halfWidth + DECORATION.rowGap + random() * gapRange;
      }
    }
  }
  return placements;
}
