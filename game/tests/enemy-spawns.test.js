import { describe, expect, it } from "vitest";
import { BOAT, ENEMY, VIEW, WORLD } from "../src/config/tuning.js";
import { isInSafeZone, sharkSpawnPoints, spawnSafeZone, urchinSpawnXs } from "../src/world/enemySpawns.js";

function seededRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

describe("enemy spawns", () => {
  it("covers the starting screen around the boat plus the margin", () => {
    const zone = spawnSafeZone();
    expect(zone.left).toBe(BOAT.x - VIEW.width / 2 - ENEMY.spawnSafeMargin);
    expect(zone.right).toBe(BOAT.x + VIEW.width / 2 + ENEMY.spawnSafeMargin);
    expect(isInSafeZone(BOAT.x, WORLD.surfaceY + 100)).toBe(true);
    expect(isInSafeZone(100, WORLD.surfaceY + 100)).toBe(false);
  });

  for (const seed of [1, 2, 3, 42, 777]) {
    it(`never spawns sharks or urchins in the safe zone (seed ${seed})`, () => {
      const random = seededRandom(seed);
      for (const point of sharkSpawnPoints(8, random)) {
        expect(isInSafeZone(point.x, point.y)).toBe(false);
        expect(point.y).toBeGreaterThan(WORLD.surfaceY);
        expect(point.y).toBeLessThan(WORLD.seabedY);
      }
      for (const x of urchinSpawnXs(10, random)) {
        expect(isInSafeZone(x, WORLD.seabedY - ENEMY.urchin.seabedOffset)).toBe(false);
      }
    });
  }
});
