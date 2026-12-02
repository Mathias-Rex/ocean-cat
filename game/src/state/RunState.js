import {
  DEFAULT_PLAYER_CHARACTER,
  DIFFICULTIES,
  INITIAL_AREA,
  OXYGEN,
  PLAYER,
  PLAYER_CHARACTERS,
} from "../config/tuning.js";
import { TEXT } from "../i18n/index.js";

/** Everything that belongs to one run: economy, lives, oxygen, cargo and area progress. */
export default class RunState {
  constructor({ difficulty = "easy", controls = "arrows", character = DEFAULT_PLAYER_CHARACTER } = {}) {
    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : "easy";
    this.controls = controls === "wasd" ? "wasd" : "arrows";
    this.character = PLAYER_CHARACTERS[character] ? character : DEFAULT_PLAYER_CHARACTER;
    this.areaIndex = 0;
    this.area = structuredClone(INITIAL_AREA);
    this.coins = 0;
    this.lives = PLAYER.startLives;
    this.upgrades = {
      extraLife: 0,
      fins: 0,
      harpoon: 0,
      capacity: 0,
      oxygen: 0,
    };
    this.cargo = [];
    this.delivered = new Set();
    this.oxygen = 1;
    this.oxygenDamageMs = 0;
    this.refillProgress = 0;
    this.isDead = false;
    this.isWon = false;
    this.elapsedSeconds = 0;
    this.threatNearby = false;
  }

  get areaName() {
    return TEXT.areas[this.area.id] ?? this.area.id;
  }

  get capacity() {
    return PLAYER.baseCapacity * 2 ** this.upgrades.capacity;
  }

  get oxygenCapacityMultiplier() {
    return 1 + (this.upgrades.oxygen * OXYGEN.upgradePercent) / 100;
  }

  get pendingValue() {
    return this.cargo.reduce((sum, item) => sum + item.value, 0);
  }

  get cleanedCount() {
    return this.delivered.size;
  }

  get totalTrash() {
    return this.area.collectibles.length;
  }

  get cleanPercent() {
    return this.totalTrash === 0 ? 100 : Math.round((this.cleanedCount / this.totalTrash) * 100);
  }
}
