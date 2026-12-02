import { describe, expect, it } from "vitest";
import { DEBUG, OXYGEN, PLAYER, SHOP } from "../src/config/tuning.js";
import RunState from "../src/state/RunState.js";
import { createPickupDefinition } from "../src/state/items.js";
import { applyPurchase, canBuy, isMaxed, missingCoins } from "../src/systems/Shop.js";
import OxygenSystem from "../src/systems/OxygenSystem.js";

describe("RunState", () => {
  it("enables debug by default only on the dev server", () => {
    expect(DEBUG.showHitboxesByDefault).toBe(import.meta.env.DEV);
    expect(DEBUG.godModeByDefault).toBe(import.meta.env.DEV);
  });

  it("starts with spec values and falls back to safe settings", () => {
    const state = new RunState({ difficulty: "unknown", controls: "joystick" });
    expect(state.difficulty).toBe("easy");
    expect(state.controls).toBe("arrows");
    expect(state.lives).toBe(PLAYER.startLives);
    expect(state.capacity).toBe(PLAYER.baseCapacity);
  });

  it("doubles capacity per upgrade: 3 → 6 → 12", () => {
    const state = new RunState();
    state.upgrades.capacity = 2;
    expect(state.capacity).toBe(12);
  });

  it("reports the clean percentage from delivered trash", () => {
    const state = new RunState();
    state.delivered.add(1);
    state.delivered.add(2);
    expect(state.cleanPercent).toBe(Math.round((2 / state.totalTrash) * 100));
  });
});

describe("createPickupDefinition", () => {
  it("adds the value of trash inside a net", () => {
    const net = createPickupDefinition({ itemId: "net", contents: ["bottle", "can"] });
    expect(net.value).toBe(15 + 10 + 10);
    expect(net.contents).toEqual(["bottle", "can"]);
  });

  it("throws for unknown items", () => {
    expect(() => createPickupDefinition({ itemId: "anchor" })).toThrow();
  });
});

describe("Shop", () => {
  it("shows the missing coins and refuses when the balance is too low", () => {
    const state = new RunState();
    state.coins = 30;
    expect(missingCoins(state, "fins")).toBe(SHOP.fins.price - 30);
    expect(canBuy(state, "fins")).toBe(false);
    expect(applyPurchase(state, "fins")).toBe(false);
    expect(state.coins).toBe(30);
  });

  it("deducts the price, records the level and respects the limit", () => {
    const state = new RunState();
    state.coins = 1000;
    expect(applyPurchase(state, "extraLife")).toBe(true);
    expect(applyPurchase(state, "extraLife")).toBe(true);
    expect(applyPurchase(state, "extraLife")).toBe(false);
    expect(isMaxed(state, "extraLife")).toBe(true);
    expect(state.lives).toBe(PLAYER.startLives + 2);
    expect(state.coins).toBe(1000 - SHOP.extraLife.price * 2);
  });
});

describe("OxygenSystem", () => {
  const player = () => ({ autoSurface: false, hasSurfaced: false });

  it("drains over the base duration and then starts surfacing", () => {
    const state = new RunState();
    const oxygen = new OxygenSystem(state);
    const cat = player();
    oxygen.update(OXYGEN.baseSeconds, OXYGEN.baseSeconds * 1000, cat);
    expect(state.oxygen).toBe(0);
    expect(cat.autoSurface).toBe(true);
  });

  it("deals damage every interval while surfacing without oxygen", () => {
    const state = new RunState();
    state.oxygen = 0;
    const oxygen = new OxygenSystem(state);
    const cat = player();
    const hits = [];
    oxygen.update(0.016, 16, cat, { onDamage: (amount) => hits.push(amount) });
    oxygen.update(0, OXYGEN.damageEveryMs * 2, cat, { onDamage: (amount) => hits.push(amount) });
    expect(hits).toEqual([OXYGEN.damageLives, OXYGEN.damageLives]);
  });

  it("keeps oxygen full in god mode", () => {
    const state = new RunState();
    state.oxygen = 0.2;
    new OxygenSystem(state).update(1, 1000, player(), { godMode: true });
    expect(state.oxygen).toBe(1);
  });

  it("stops draining oxygen after the run ends", () => {
    const state = new RunState();
    const oxygen = new OxygenSystem(state);
    const cat = player();
    oxygen.stop();
    oxygen.update(10, 10_000, cat, { onDamage: () => { throw new Error("dead run took oxygen damage"); } });
    expect(state.oxygen).toBe(1);
    expect(cat.autoSurface).toBe(false);
  });
});
