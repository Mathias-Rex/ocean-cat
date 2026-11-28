import { describe, expect, it } from "vitest";
import { BOAT, DECORATION } from "../src/config/tuning.js";
import { footprintHalfWidth, freeSegments, layoutDecorations } from "../src/world/decorationLayout.js";
import SwimOrientation from "../src/entities/SwimOrientation.js";

// Deterministic pseudo-random sequence so failures are reproducible.
function seededRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

describe("layoutDecorations", () => {
  for (const seed of [1, 7, 42, 1234, 99999]) {
    it(`keeps rows apart and the play plane empty (seed ${seed})`, () => {
      const placements = layoutDecorations({ boatX: BOAT.x, random: seededRandom(seed) });
      const rows = Map.groupBy(placements, (placement) => placement.renderZ);
      const expectedPlanes = [-2, -1, 1, 2].map((level) => level * DECORATION.layerSpacing);
      expect([...rows.keys()].sort((a, b) => a - b)).toEqual(expectedPlanes);
      for (const row of rows.values()) {
        expect(row).toHaveLength(DECORATION.itemsPerLayer);
        const sorted = [...row].sort((a, b) => a.x - b.x);
        for (let i = 1; i < sorted.length; i += 1) {
          const gap = sorted[i].x - sorted[i - 1].x;
          const needed =
            footprintHalfWidth(sorted[i].kind, sorted[i].scale) +
            footprintHalfWidth(sorted[i - 1].kind, sorted[i - 1].scale);
          expect(gap).toBeGreaterThanOrEqual(needed);
        }
      }
    });
  }

  it("keeps the area around the boat free", () => {
    const placements = layoutDecorations({ boatX: BOAT.x, random: seededRandom(3) });
    for (const placement of placements) {
      expect(Math.abs(placement.x - BOAT.x)).toBeGreaterThanOrEqual(DECORATION.boatClearance);
    }
    expect(freeSegments(BOAT.x)).toHaveLength(2);
  });
});

describe("SwimOrientation", () => {
  it("rolls belly-down when the swimmer turns to face left", () => {
    const orientation = new SwimOrientation(0);
    for (let i = 0; i < 120; i += 1) orientation.update(1 / 60, Math.PI);
    expect(Math.abs(orientation.heading)).toBeCloseTo(Math.PI);
    expect(orientation.roll).toBeCloseTo(Math.PI);
  });

  it("swings the nose over the top during a full reversal", () => {
    const orientation = new SwimOrientation(0);
    orientation.update(0.05, Math.PI);
    expect(orientation.heading).toBeLessThan(0);
  });

  it("snap sets heading and roll immediately", () => {
    const orientation = new SwimOrientation();
    orientation.snap(Math.PI);
    expect(orientation.roll).toBeCloseTo(Math.PI);
  });
});
