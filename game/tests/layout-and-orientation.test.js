import { describe, expect, it } from "vitest";
import { BOAT, DECORATION } from "../src/config/tuning.js";
import {
  decorationPlanes,
  footprintHalfWidth,
  freeSegments,
  layoutDecorations,
  maxScalePercent,
  pickKind,
} from "../src/world/decorationLayout.js";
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
    it(`packs dense, non-overlapping rows outside the play plane (seed ${seed})`, () => {
      const placements = layoutDecorations({ boatX: BOAT.x, random: seededRandom(seed) });
      const rows = Map.groupBy(placements, (placement) => placement.renderZ);
      const expectedPlanes = [-3, -2, -1, 1, 2].map((level) => level * DECORATION.layerSpacing);
      expect([...rows.keys()].sort((a, b) => a - b)).toEqual(expectedPlanes);
      const segments = freeSegments(BOAT.x);
      for (const [renderZ, row] of rows) {
        // Dense: far more than the former 4 items per row (the far-back plane holds only big pieces).
        expect(row.length).toBeGreaterThanOrEqual(renderZ === -3 * DECORATION.layerSpacing ? 6 : 10);
        if (renderZ > 0) expect(row.some((placement) => placement.kind === "seabedCliff")).toBe(false);
        const sorted = [...row].sort((a, b) => a.x - b.x);
        for (let i = 1; i < sorted.length; i += 1) {
          const gap = sorted[i].x - sorted[i - 1].x;
          const needed =
            footprintHalfWidth(sorted[i].kind, sorted[i].scale) +
            footprintHalfWidth(sorted[i - 1].kind, sorted[i - 1].scale) +
            DECORATION.rowGap;
          expect(gap).toBeGreaterThanOrEqual(needed - 1e-9);
        }
        for (const placement of row) {
          const half = footprintHalfWidth(placement.kind, placement.scale);
          const inside = segments.some(
            (segment) => placement.x - half >= segment.start && placement.x + half <= segment.end,
          );
          expect(inside).toBe(true);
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

  it("picks kinds by weight and keeps cliffs out of the front planes", () => {
    const random = seededRandom(5);
    const front = new Set(Array.from({ length: 500 }, () => pickKind(random, true)));
    const back = new Set(Array.from({ length: 500 }, () => pickKind(random, false)));
    expect(front.has("seabedCliff")).toBe(false);
    expect(back.has("seabedCliff")).toBe(true);
    expect(back.has("seabedStones")).toBe(true);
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

describe("decoration scale limits", () => {
  it("keeps the global maximum behind, caps front planes and cliffs", () => {
    expect(maxScalePercent("seabedRock", false)).toBe(DECORATION.maxScalePercent);
    expect(maxScalePercent("seabedRock", true)).toBe(DECORATION.frontMaxScalePercent);
    expect(maxScalePercent("seabedCliff", false)).toBe(150);
  });

  it("never exceeds the limits in a generated layout", () => {
    let value = 11;
    const random = () => {
      value = (value * 16807) % 2147483647;
      return (value - 1) / 2147483646;
    };
    const minByZ = new Map(decorationPlanes().map((plane) => [plane.renderZ, plane.minPercent / 100]));
    for (const placement of layoutDecorations({ boatX: BOAT.x, random })) {
      const min = minByZ.get(placement.renderZ);
      const limit = Math.max(min, maxScalePercent(placement.kind, placement.renderZ > 0) / 100);
      expect(placement.scale).toBeGreaterThanOrEqual(min - 1e-9);
      expect(placement.scale).toBeLessThanOrEqual(limit + 1e-9);
    }
  });

  it("adds a third back plane whose minimum is twice the normal minimum", () => {
    const planes = decorationPlanes();
    expect(planes.filter((plane) => plane.renderZ < 0)).toHaveLength(3);
    expect(planes.filter((plane) => plane.renderZ > 0)).toHaveLength(2);
    const farBack = planes.find((plane) => plane.level === -3);
    expect(farBack.minPercent).toBe(DECORATION.minScalePercent * 2);
    expect(planes.find((plane) => plane.level === -1).minPercent).toBe(DECORATION.minScalePercent);
  });

  it("darkens the second and third back planes only", () => {
    const shade = Object.fromEntries(decorationPlanes().map((plane) => [plane.level, plane.shade]));
    expect(shade[-1]).toBe(1);
    expect(shade[1]).toBe(1);
    expect(shade[2]).toBe(1);
    expect(shade[-2]).toBeLessThan(1);
    expect(shade[-3]).toBeLessThan(shade[-2]);
  });
});
