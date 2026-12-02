import Phaser from "phaser";
import { BOAT, DEBUG, DIFFICULTIES, ENEMY, MENU_OCEAN, PLAYER, PLAYER_CHARACTERS, VIEW, WORLD } from "../config/tuning.js";
import { TEXT } from "../i18n/index.js";
import RunState from "../state/RunState.js";
import { buildOceanStage, destroyOceanStage, spawnMenuSharks } from "./oceanStage.js";
import { isInSafeZone, sharkSpawnPoints, urchinSpawnXs } from "../world/enemySpawns.js";
import { hitboxesOverlap } from "../systems/CollisionSystem.js";
import InputController from "../systems/InputController.js";
import OxygenSystem from "../systems/OxygenSystem.js";
import { applyPurchase } from "../systems/Shop.js";
import {
  HarpoonEntity,
  PickupEntity,
  PlayerEntity,
  SpritePlayerEntity,
  SharkEntity,
  SpearEntity,
  UrchinEntity,
} from "../entities/Actors.js";

// Shared services (ui, audio, models) are handed over through the Phaser game registry under this key.
export const APP_KEY = "app";

const HURT_COLOR = 0xff3b30;

/** Registers the scene's UI actions and drops them when the scene shuts down. */
function bindUiActions(scene, actions) {
  const ui = scene.registry.get(APP_KEY).ui;
  ui.setActions(scene, actions);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => ui.clearActions(scene));
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  create() {
    this.scene.start("Preload");
  }
}

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super("Preload");
  }

  async create() {
    const app = this.registry.get(APP_KEY);
    app.ui.showLoading(0, TEXT.loading.initial);
    const loaded = await app.loadAssets((progress, key, error) => {
      app.ui.showLoading(progress, error ? TEXT.loading.failed(key) : TEXT.loading.item(key));
    });
    for (const failure of loaded.failures)
      console.warn(`Model failed to load, using a placeholder box: ${failure.key}`, failure.error);
    app.models = loaded.assets;
    app.loadFailures = loaded.failures.map((failure) => failure.key);
    this.scene.start("Menu");
  }
}

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("Menu");
  }

  create() {
    const app = this.registry.get(APP_KEY);
    // Live backdrop: the starting screen with the rocking boat and patrolling sharks, but no cat.
    // Nothing here carries over to a run; the game scene builds its own world from scratch.
    this.state = { elapsedSeconds: 0 };
    this.player = null;
    this.cameraX = BOAT.x;
    this.cameraY = VIEW.height / 2;
    buildOceanStage(this, app.models);
    this.sharks = spawnMenuSharks(this);
    this.worldObjects.syncAll();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => destroyOceanStage(this));
    app.audio.play("menu");
    const showMenu = () => app.ui.showMainMenu(app.audio.settings, app.loadFailures);
    bindUiActions(this, {
      startRun: (settings) => this.scene.start("Play", settings),
      openSettings: () => app.ui.showSettings(),
      back: showMenu,
    });
    // Escape closes the guide/settings panels and returns to the main menu.
    const onKeyDown = (event) => {
      if (event.code === "Escape" && app.ui.view !== "menu") showMenu();
    };
    window.addEventListener("keydown", onKeyDown);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener("keydown", onKeyDown));
    showMenu();
  }

  /** Decorations in front of the play plane fade when a shark swims behind them. */
  coverTargets() {
    return this.sharks;
  }

  update(_time, deltaMs) {
    if (!this.worldView) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.state.elapsedSeconds += dt;
    this.worldObjects.update(dt, dt * 1000);
    this.worldView.update(dt, {
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      focusX: this.cameraX,
      focusY: this.cameraY,
      depth: MENU_OCEAN.depth,
    });
  }
}

export class PlayScene extends Phaser.Scene {
  constructor() {
    super({ key: "Play" });
  }

  create(settings = {}) {
    const app = this.registry.get(APP_KEY);
    this.ui = app.ui;
    this.audio = app.audio;
    this.state = new RunState(settings);
    this.debug = { hitboxes: DEBUG.showHitboxesByDefault, godMode: DEBUG.godModeByDefault };
    // Everything is created anew for every run: scenery first, then the cat, trash and enemies.
    buildOceanStage(this, app.models, { showHitboxes: this.debug.hitboxes });
    this.oxygen = new OxygenSystem(this.state);
    this.controls = new InputController(this.state.controls, {
      onPause: () => this.handleEscape(),
      onToggleDebug: () => this.toggleDebug(),
      onCollectReleased: () => {
        if (this.player) this.player.pickupMs = 0;
      },
    });
    this.atDock = false;
    this.paused = false;
    this.terminal = false;
    this.pickups = [];
    this.sharks = [];
    this.urchins = [];

    const character = PLAYER_CHARACTERS[this.state.character] ?? PLAYER_CHARACTERS.classic;
    const playerX = BOAT.x + PLAYER.start.offsetFromBoatX;
    const playerY = WORLD.surfaceY + PLAYER.start.yBelowSurface;
    this.player =
      character.type === "sprite"
        ? new SpritePlayerEntity(this, playerX, playerY, app.models[character.textureKey])
        : new PlayerEntity(this, playerX, playerY, { modelKey: character.modelKey });
    this.cameraX = this.clampCameraX(this.player.x);
    this.cameraY = this.clampCameraY(this.player.y);
    // The cat starts beside the boat; the shop opens only after it has swum away and come back.
    this.dockLock = true;
    this.harpoon = null;
    for (const entry of this.state.area.collectibles) this.pickups.push(new PickupEntity(this, entry));
    this.spawnEnemies();

    bindUiActions(this, {
      pause: () => this.openPause(),
      resume: () => this.closePause(),
      openSettings: () => this.ui.showPause(this.state, "settings"),
      openQuit: () => this.ui.showPause(this.state, "confirm"),
      back: () => this.ui.showPause(this.state, "main"),
      restartArea: () => this.restartRun(this.audio.settings),
      controlsChanged: (layout) => this.changeControls(layout),
      closePanel: () => this.closeDock(),
      sell: () => this.sellCargo(),
      buy: (item) => this.buy(item),
      startRun: (nextSettings) => this.restartRun(nextSettings),
      confirmQuit: () => this.scene.start("Menu"),
      returnMenu: () => this.scene.start("Menu"),
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());
    this.ui.showHud(this.state);
    this.audio.play("gameplay");
    this.worldObjects.syncAll();
  }

  clampCameraX(x) {
    return Phaser.Math.Clamp(x, VIEW.width / 2, WORLD.width - VIEW.width / 2);
  }

  clampCameraY(y) {
    return Phaser.Math.Clamp(y, VIEW.height / 2, WORLD.height - VIEW.height / 2);
  }

  /** Restarts the run (the only area) with the saved settings, e.g. a new difficulty (spec/game.md). */
  restartRun(
    nextSettings = {
      difficulty: this.state.difficulty,
      controls: this.state.controls,
      character: this.state.character,
    },
  ) {
    this.audio.stopAll();
    this.scene.restart({
      difficulty: nextSettings.difficulty,
      controls: nextSettings.controls,
      character: nextSettings.character,
    });
  }

  /** The movement layout can change during a run and applies immediately (spec/controls.md). */
  changeControls(layout) {
    this.state.controls = layout === "wasd" ? "wasd" : "arrows";
    this.controls.setLayout(this.state.controls);
    this.ui.toast(TEXT.toast.controlsChanged);
  }

  /** Enemies spawn only outside the starting screen and its safety margin (src/world/enemySpawns.js). */
  spawnEnemies() {
    const count = DIFFICULTIES[this.state.difficulty];
    for (const point of sharkSpawnPoints(count.sharks)) this.sharks.push(new SharkEntity(this, point.x, point.y));
    for (const x of urchinSpawnXs(count.urchins)) this.urchins.push(new UrchinEntity(this, x));
  }

  /** Playable objects that covering decorations must not hide. */
  coverTargets() {
    return [this.player, ...this.sharks, ...this.urchins, ...this.pickups];
  }

  toggleDebug() {
    if (this.terminal) return;
    const enabled = !(this.debug.hitboxes || this.debug.godMode);
    this.debug.hitboxes = enabled;
    this.debug.godMode = enabled;
    this.collisionSystem.setShowHitboxes(enabled);
    if (enabled) {
      this.oxygen.fill(this.player);
      this.state.lives = PLAYER.startLives + this.state.upgrades.extraLife;
      if (this.atDock) this.ui.showDock(this.state);
      else this.updateHud();
    }
    this.ui.toast(TEXT.toast.debug(enabled));
  }

  update(_time, deltaMs) {
    if (!this.worldView || this.terminal) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    const stepMs = dt * 1000;
    if (this.atDock) {
      this.oxygen.refill(dt, this.player);
      this.ui.updateDockOxygen(this.state.oxygen);
    } else if (!this.paused) {
      this.state.elapsedSeconds += dt;
      this.oxygen.update(dt, stepMs, this.player, {
        godMode: this.debug.godMode,
        onDamage: (amount) => this.damage(amount, TEXT.damage.oxygen, true),
      });
      this.worldObjects.update(dt, stepMs);
      if (this.controls.consumeFire()) this.player.fireHarpoon();
      this.collisionSystem.update();
      // A collision can end the run. Do not let the rest of this frame redraw the HUD over game over.
      if (this.terminal) return;
      this.checkDock();
      this.state.threatNearby = this.sharks.some((shark) => shark.isChasing);
      this.updateHud();
      this.cameraX = this.clampCameraX(this.player.x);
      this.cameraY = this.clampCameraY(this.player.y);
    }
    if (this.terminal) return;
    const depth = Phaser.Math.Clamp((this.player.y - WORLD.surfaceY) / (WORLD.seabedY - WORLD.surfaceY), 0, 1);
    const worldDelta = this.atDock || this.paused ? 0 : dt;
    this.worldView.update(worldDelta, {
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      focusX: this.player.x,
      focusY: this.player.y,
      depth,
    });
  }

  /** Docking happens when the cat touches the boat's hitbox; leaving it re-arms the shop. */
  checkDock() {
    const touching = hitboxesOverlap(this.player, this.boat);
    if (!touching) this.dockLock = false;
    if (touching && !this.dockLock && !this.atDock) {
      this.atDock = true;
      this.dockLock = true;
      this.controls.release();
      this.ui.showDock(this.state);
    }
  }

  closeDock() {
    this.atDock = false;
    this.state.refillProgress = 0;
    this.ui.showHud(this.state);
  }

  /** Escape: open the pause menu, step back from a pause sub-view, or resume. */
  handleEscape() {
    if (this.atDock || this.terminal) return;
    if (!this.paused) this.openPause();
    else if (this.ui.pauseView && this.ui.pauseView !== "main") this.ui.showPause(this.state, "main");
    else this.closePause();
  }

  openPause() {
    if (this.atDock || this.paused || this.terminal) return;
    this.paused = true;
    this.controls.release();
    this.ui.showPause(this.state, "main");
  }

  closePause() {
    if (!this.paused) return;
    this.paused = false;
    this.ui.showHud(this.state);
  }

  updateHud() {
    if (!this.atDock && !this.paused) this.ui.showHud(this.state);
  }

  damage(amount, reason, ignoreInvulnerability = false) {
    if (this.debug.godMode || this.terminal) return;
    if (!ignoreInvulnerability && this.player.invulnerableMs > 0) return;
    this.state.lives = Math.max(0, this.state.lives - amount);
    this.player.invulnerableMs = PLAYER.invulnerableMs;
    this.worldView.flash(this.player, HURT_COLOR, PLAYER.hurtFlashMs);
    this.ui.flashDamage();
    this.ui.toast(TEXT.toast.damage(reason, amount), true);
    this.updateHud();
    if (this.state.lives <= 0) this.gameOver();
  }

  collect(pickup) {
    this.state.cargo.push({
      ...pickup.definition,
      pickupId: pickup.id,
      countsTowardClean: pickup.countsTowardClean,
    });
    pickup.destroy();
    this.pickups = this.pickups.filter((item) => item !== pickup);
    this.spawnReplacementTrash(pickup);
    this.ui.toast(TEXT.toast.collected(pickup.definition.name));
    this.updateHud();
  }

  /** Replaces every collected item with a bonus copy outside the starting safe zone. */
  spawnReplacementTrash(pickup) {
    const surfaceItem = pickup.itemId === "bottle";
    const shallowItem = pickup.y < VIEW.height;
    const minY = surfaceItem
      ? WORLD.surfaceY + 18
      : shallowItem
        ? WORLD.surfaceY + 70
        : VIEW.height + 35;
    const maxY = surfaceItem
      ? WORLD.surfaceY + 100
      : shallowItem
        ? VIEW.height - 70
        : WORLD.seabedY - PLAYER.bottomClearance - 35;
    const minX = WORLD.edgePadding + 100;
    const maxX = WORLD.width - minX;
    let position = null;

    for (let attempt = 0; attempt < 120 && !position; attempt += 1) {
      const candidate = {
        x: minX + Math.random() * (maxX - minX),
        y: minY + Math.random() * (maxY - minY),
      };
      if (isInSafeZone(candidate.x, candidate.y)) continue;
      if (Math.hypot(candidate.x - this.player.x, candidate.y - this.player.y) < PLAYER.pickupRadius * 2) continue;
      if (this.pickups.some((item) => Math.hypot(candidate.x - item.x, candidate.y - item.y) < 120)) continue;
      if (this.sharks.some((shark) => Math.hypot(candidate.x - shark.x, candidate.y - shark.y) < ENEMY.shark.collision.rx + 40)) continue;
      if (this.urchins.some((urchin) => Math.hypot(candidate.x - urchin.x, candidate.y - urchin.y) < 70)) continue;
      position = candidate;
    }

    // The full map has ample room; this deep corner is only a deterministic last resort.
    position ??= { x: WORLD.width - 200, y: WORLD.seabedY - 80 };
    this.pickups.push(
      new PickupEntity(this, {
        itemId: pickup.itemId,
        contents: pickup.definition.contents,
        countsTowardClean: false,
        ...position,
      }),
    );
  }

  spawnSpear(x, y, angle) {
    new SpearEntity(this, x, y, angle);
  }

  sellCargo() {
    if (!this.state.cargo.length) return;
    this.state.coins += this.state.pendingValue;
    for (const item of this.state.cargo) {
      if (item.countsTowardClean) this.state.delivered.add(item.pickupId);
    }
    this.state.cargo = [];
    this.ui.toast(TEXT.toast.sold);
    this.ui.showDock(this.state);
    if (this.state.delivered.size >= this.state.totalTrash) this.completeArea();
  }

  buy(id) {
    if (!applyPurchase(this.state, id)) return;
    if (id === "harpoon") this.harpoon = new HarpoonEntity(this, this.player);
    this.ui.showDock(this.state);
  }

  completeArea() {
    this.terminal = true;
    this.state.isWon = true;
    this.ui.showWin(this.state);
  }

  gameOver() {
    if (this.terminal) return;
    this.terminal = true;
    this.state.isDead = true;
    this.controls?.release();
    this.controls?.destroy();
    this.controls = null;
    this.oxygen.stop();
    this.audio.play("gameOver", { restart: true });
    this.ui.showGameOver(this.state);
  }

  cleanup() {
    this.controls?.destroy();
    this.controls = null;
    destroyOceanStage(this);
  }
}
