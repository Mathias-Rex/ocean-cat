import { describe, expect, it } from "vitest";
import { hitboxesOverlap, hitboxPose } from "../src/systems/CollisionSystem.js";

const ellipse = (x, y, rx, ry, angle = 0, extra = {}) => ({
  x,
  y,
  hitbox: { type: "ellipse", rx, ry, ...extra },
  hitboxAngle: angle,
});
const circle = (x, y, radius) => ({ x, y, hitbox: { type: "circle", radius } });
const cat = (angle) => ellipse(0, 0, 46, 26, angle);
const probe = (x, y) => ellipse(x, y, 5, 5);

describe("hitboxesOverlap", () => {
  it("uses the long axis horizontally when the cat swims sideways", () => {
    expect(hitboxesOverlap(cat(0), probe(48, 0))).toBe(true);
    expect(hitboxesOverlap(cat(0), probe(0, 48))).toBe(false);
  });

  it("turns the hitbox with the model when the cat swims vertically", () => {
    expect(hitboxesOverlap(cat(Math.PI / 2), probe(48, 0))).toBe(false);
    expect(hitboxesOverlap(cat(Math.PI / 2), probe(0, 48))).toBe(true);
  });

  it("detects crossed ellipses whose centres are inside neither", () => {
    expect(hitboxesOverlap(ellipse(0, 0, 100, 5), ellipse(0, 0, 100, 5, Math.PI / 2))).toBe(true);
    expect(hitboxesOverlap(ellipse(-60, 0, 50, 5), ellipse(40, -60, 5, 50))).toBe(false);
  });

  it("handles circles exactly", () => {
    expect(hitboxesOverlap(circle(0, 0, 10), circle(19, 0, 10))).toBe(true);
    expect(hitboxesOverlap(circle(0, 0, 10), circle(21, 0, 10))).toBe(false);
  });

  it("returns false when an entity has no hitbox", () => {
    expect(hitboxesOverlap({ x: 0, y: 0, hitbox: null }, probe(0, 0))).toBe(false);
  });
});

describe("hitboxPose", () => {
  it("rotates the hitbox offset with the entity", () => {
    const entity = ellipse(100, 100, 10, 10, Math.PI / 2, { offsetX: 20, offsetY: 0 });
    const pose = hitboxPose(entity);
    expect(pose.x).toBeCloseTo(100);
    expect(pose.y).toBeCloseTo(120);
  });

  it("mirrors the vertical offset when the swimmer is rolled belly-down to the left", () => {
    const entity = { ...ellipse(0, 0, 10, 10, Math.PI, { offsetY: 8 }), hitboxMirrored: true };
    const pose = hitboxPose(entity);
    expect(pose.y).toBeCloseTo(8);
  });
});
