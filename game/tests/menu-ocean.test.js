import { describe, expect, it } from "vitest";
import { BOAT, MENU_OCEAN, VIEW } from "../src/config/tuning.js";
import { menuSharkPatrolBounds, menuSharkSlots } from "../src/world/enemySpawns.js";

describe("menu backdrop sharks", () => {
  const left = BOAT.x - VIEW.width / 2;
  const laneHeight = (MENU_OCEAN.sharkMaxY - MENU_OCEAN.sharkMinY) / MENU_OCEAN.sharkCount;

  for (const fixed of [0, 0.5, 0.999]) {
    it(`start on the visible starting screen in separate slices and lanes (random = ${fixed})`, () => {
      const slots = menuSharkSlots(() => fixed);
      expect(slots).toHaveLength(MENU_OCEAN.sharkCount);
      for (const slot of slots) {
        expect(slot.x).toBeGreaterThan(left);
        expect(slot.x).toBeLessThan(left + VIEW.width);
        expect(slot.y).toBeGreaterThanOrEqual(MENU_OCEAN.sharkMinY);
        expect(slot.y).toBeLessThanOrEqual(MENU_OCEAN.sharkMaxY);
      }
      const xs = slots.map((slot) => slot.x).sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i += 1) {
        expect(xs[i] - xs[i - 1]).toBeGreaterThan(VIEW.width / MENU_OCEAN.sharkCount / 3);
      }
      const lanes = new Set(slots.map((slot) => Math.floor((slot.y - MENU_OCEAN.sharkMinY) / laneHeight)));
      expect(lanes.size).toBe(MENU_OCEAN.sharkCount);
    });
  }

  it("turn around just outside the visible screen", () => {
    const bounds = menuSharkPatrolBounds();
    expect(bounds.minX).toBe(left - MENU_OCEAN.sharkTurnMargin);
    expect(bounds.maxX).toBe(left + VIEW.width + MENU_OCEAN.sharkTurnMargin);
  });
});
