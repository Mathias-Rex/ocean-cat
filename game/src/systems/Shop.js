import { SHOP } from "../config/tuning.js";

// Pure shop rules (spec/economy.md). The scene applies side effects such as spawning the harpoon.

export function purchaseLevel(state, id) {
  return state.upgrades[id] ?? 0;
}

export function isMaxed(state, id) {
  const rule = SHOP[id];
  return !rule || purchaseLevel(state, id) >= rule.maxPurchases;
}

/** Coins still needed to afford the item; 0 when it is affordable. */
export function missingCoins(state, id) {
  const rule = SHOP[id];
  return rule ? Math.max(0, rule.price - state.coins) : 0;
}

export function canBuy(state, id) {
  return !isMaxed(state, id) && missingCoins(state, id) === 0;
}

/** Deducts the price and records the upgrade. Returns false (and changes nothing) when not allowed. */
export function applyPurchase(state, id) {
  if (!canBuy(state, id)) return false;
  state.coins -= SHOP[id].price;
  state.upgrades[id] = purchaseLevel(state, id) + 1;
  if (id === "extraLife") state.lives += 1;
  return true;
}
