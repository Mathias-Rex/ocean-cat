import { BOAT, ENEMY, MENU_OCEAN, VIEW, WORLD } from "../config/tuning.js";

const MAX_ATTEMPTS = 200;

/**
 * The starting screen (middle screen of the top row, where the boat floats) grown by a safety margin.
 * No enemy may spawn inside it, so the player never starts next to a threat (spec/enemy.md).
 */
export function spawnSafeZone() {
  const margin = ENEMY.spawnSafeMargin;
  return {
    left: BOAT.x - VIEW.width / 2 - margin,
    right: BOAT.x + VIEW.width / 2 + margin,
    top: 0,
    bottom: VIEW.height + margin,
  };
}

export function isInSafeZone(x, y, zone = spawnSafeZone()) {
  return x >= zone.left && x <= zone.right && y >= zone.top && y <= zone.bottom;
}

/** Shark spawn points: anywhere outside the safe zone, deeper points more likely (spec/enemy.md). */
export function sharkSpawnPoints(count, random = Math.random) {
  const zone = spawnSafeZone();
  const points = [];
  for (let i = 0; i < count; i += 1) {
    let point = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS && !point; attempt += 1) {
      const x = WORLD.edgePadding + 100 + random() * (WORLD.width - 2 * (WORLD.edgePadding + 100));
      const depth = Math.pow(random(), 0.62);
      const y = WORLD.surfaceY + 90 + depth * (WORLD.seabedY - WORLD.surfaceY - 120);
      if (!isInSafeZone(x, y, zone)) point = { x, y };
    }
    // Fallback (practically unreachable): a deep corner, far from the start.
    points.push(point ?? { x: WORLD.width - 200, y: WORLD.seabedY - 120 });
  }
  return points;
}

/** Urchin x positions on the seabed, outside the safe zone's horizontal span when it reaches the seabed. */
export function urchinSpawnXs(count, random = Math.random) {
  const zone = spawnSafeZone();
  const urchinY = WORLD.seabedY - ENEMY.urchin.seabedOffset;
  const xs = [];
  for (let i = 0; i < count; i += 1) {
    let x = 160 + random() * (WORLD.width - 320);
    for (let attempt = 0; attempt < MAX_ATTEMPTS && isInSafeZone(x, urchinY, zone); attempt += 1) {
      x = 160 + random() * (WORLD.width - 320);
    }
    xs.push(x);
  }
  return xs;
}

/**
 * Start slots of the menu backdrop sharks: each gets its own horizontal slice of the visible starting
 * screen and its own depth lane (lanes interleaved), so they never start on top of each other.
 * @returns {{x: number, y: number}[]}
 */
export function menuSharkSlots(random = Math.random) {
  const left = BOAT.x - VIEW.width / 2;
  const count = MENU_OCEAN.sharkCount;
  const laneHeight = (MENU_OCEAN.sharkMaxY - MENU_OCEAN.sharkMinY) / count;
  return Array.from({ length: count }, (_, i) => ({
    x: left + ((i + 0.2 + random() * 0.6) * VIEW.width) / count,
    y: MENU_OCEAN.sharkMinY + (((i * 2) % count) + 0.25 + random() * 0.5) * laneHeight,
  }));
}

/** Patrol turning points of the menu sharks: a little outside the visible starting screen. */
export function menuSharkPatrolBounds() {
  const left = BOAT.x - VIEW.width / 2;
  return { minX: left - MENU_OCEAN.sharkTurnMargin, maxX: left + VIEW.width + MENU_OCEAN.sharkTurnMargin };
}
