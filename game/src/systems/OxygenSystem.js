import { OXYGEN } from "../config/tuning.js";

/** Oxygen drain, refill at the boat, and the out-of-oxygen surfacing rule (spec/cat.md). */
export default class OxygenSystem {
  constructor(state) {
    this.state = state;
    this.active = true;
  }

  stop() {
    this.active = false;
  }

  refill(deltaSeconds, player) {
    if (!this.active) return;
    const state = this.state;
    state.refillProgress += deltaSeconds;
    state.oxygen = Math.min(1, state.oxygen + deltaSeconds / OXYGEN.refillSeconds);
    state.oxygenDamageMs = 0;
    player.autoSurface = false;
    player.hasSurfaced = false;
  }

  fill(player) {
    if (!this.active) return;
    this.state.oxygen = 1;
    this.state.oxygenDamageMs = 0;
    player.autoSurface = false;
    player.hasSurfaced = false;
  }

  update(deltaSeconds, deltaMs, player, { godMode = false, onDamage = () => {} } = {}) {
    if (!this.active) return;
    const state = this.state;
    if (godMode) {
      this.fill(player);
      return;
    }
    const capacitySeconds = OXYGEN.baseSeconds * state.oxygenCapacityMultiplier;
    if (state.oxygen > 0) state.oxygen = Math.max(0, state.oxygen - deltaSeconds / capacitySeconds);
    if (state.oxygen <= 0 && !player.hasSurfaced && !player.autoSurface) {
      player.autoSurface = true;
      state.oxygenDamageMs = 0;
    }
    if (!player.autoSurface) {
      state.oxygenDamageMs = 0;
      return;
    }
    // The timer starts when oxygen runs out; the first half life is lost after a full interval.
    state.oxygenDamageMs += deltaMs;
    while (state.oxygenDamageMs >= OXYGEN.damageEveryMs) {
      state.oxygenDamageMs -= OXYGEN.damageEveryMs;
      onDamage(OXYGEN.damageLives);
    }
  }
}
