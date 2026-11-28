import Phaser from "phaser";
import { BOAT, BUBBLES, DEBUG, DECORATION, DIFFICULTIES, MODEL_SPECS, PIXELS_PER_METER, PLAYER, SHOP, VIEW, WORLD } from "../config/tuning.js";
import RunState from "../state/RunState.js";
import ThreeWorld from "../world/ThreeWorld.js";
import WorldObjectRegistry from "../world/WorldObjectRegistry.js";
import CollisionSystem, { hitboxesOverlap } from "../systems/CollisionSystem.js";
import InputController from "../systems/InputController.js";
import OxygenSystem from "../systems/OxygenSystem.js";
import { BubbleEntity, BoatEntity, EnvironmentEntity, HarpoonEntity, PickupEntity, PlayerEntity, SeabedDecorationEntity, SharkEntity, SpearEntity, UrchinEntity } from "../entities/Actors.js";

// Shared services (ui, audio, models) are handed over through the Phaser game registry under this key.
export const APP_KEY = "app";

/** Registers the scene's UI actions and drops them when the scene shuts down. */
function bindUiActions(scene, actions) {
  const ui = scene.registry.get(APP_KEY).ui;
  ui.setActions(scene, actions);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => ui.clearActions(scene));
}

export class BootScene extends Phaser.Scene {
  constructor() { super("Boot"); }
  create() { this.scene.start("Preload"); }
}

export class PreloadScene extends Phaser.Scene {
  constructor() { super("Preload"); }
  async create() {
    const app = this.registry.get(APP_KEY);
    app.ui.showLoading(0, "A viz alatti vilag betoltese");
    const loaded = await app.loadAssets((progress, key, error) => {
      app.ui.showLoading(progress, error ? `Nem sikerult betolteni: ${key}` : `Betoltes: ${key}`);
    });
    for (const failure of loaded.failures) console.warn(`Model failed to load, using a placeholder box: ${failure.key}`, failure.error);
    app.models = loaded.assets;
    app.loadFailures = loaded.failures.map((failure) => failure.key);
    this.scene.start("Menu");
  }
}

export class MenuScene extends Phaser.Scene {
  constructor() { super("Menu"); }
  create() {
    const app = this.registry.get(APP_KEY);
    app.audio.play("menu");
    const showMenu = () => app.ui.showMainMenu(app.audio.settings, app.loadFailures);
    bindUiActions(this, {
      startRun: (settings) => this.scene.start("Play", settings),
      back: showMenu,
    });
    showMenu();
  }
}

export class PlayScene extends Phaser.Scene {
  constructor() { super({ key: "Play" }); }

  create(settings = {}) {
    const app = this.registry.get(APP_KEY);
    this.ui = app.ui;
    this.audio = app.audio;
    this.state = new RunState(settings);
    this.debug = { hitboxes: DEBUG.showHitboxesByDefault, godMode: DEBUG.godModeByDefault };
    this.worldView = new ThreeWorld(document.querySelector("#world-canvas"), app.models, document.querySelector("#depth-shade"));
    this.worldObjects = new WorldObjectRegistry();
    this.collisionSystem = new CollisionSystem(this.worldView, this.worldObjects, { showHitboxes: this.debug.hitboxes });
    this.oxygen = new OxygenSystem(this.state);
    this.controls = new InputController(this.state.controls, {
      onPause: () => (this.paused ? this.closePause() : this.openPause()),
      onToggleDebug: () => this.toggleDebug(),
      onCollectReleased: () => { if (this.player) this.player.pickupMs = 0; },
    });
    this.atDock = false;
    this.paused = false;
    this.terminal = false;
    this.pickups = [];
    this.sharks = [];
    this.urchins = [];
    this.cameraX = VIEW.width / 2;
    this.cameraY = VIEW.height / 2;

    this.environment = new EnvironmentEntity(this);
    this.spawnSeabedDecorations();
    this.boat = new BoatEntity(this, BOAT.x, WORLD.surfaceY);
    this.player = new PlayerEntity(this, PLAYER.start.x, WORLD.surfaceY + PLAYER.start.yBelowSurface);
    // The cat starts beside the boat; the shop opens only after it has swum away and come back.
    this.dockLock = true;
    this.harpoon = null;
    this.spawnBubbles();
    for (const item of this.state.area.collectibles) this.pickups.push(new PickupEntity(this, item.itemId, item.x, item.y));
    this.spawnEnemies();

    bindUiActions(this, {
      pause: () => this.openPause(),
      resume: () => this.closePause(),
      closePanel: () => this.closeDock(),
      sell: () => this.sellCargo(),
      buy: (item) => this.buy(item),
      startRun: (nextSettings = { difficulty: this.state.difficulty, controls: this.state.controls }) => {
        this.audio.stopAll();
        this.scene.restart(nextSettings);
      },
      confirmQuit: () => this.scene.start("Menu"),
      returnMenu: () => this.scene.start("Menu"),
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());
    this.ui.showHud(this.state);
    this.audio.play("gameplay");
    this.worldObjects.syncAll();
  }

  spawnBubbles() {
    for (let i = 0; i < BUBBLES.count; i += 1) {
      const x = Math.random() * WORLD.width;
      const y = WORLD.surfaceY + 80 + Math.random() * (WORLD.seabedY - WORLD.surfaceY - 100);
      new BubbleEntity(this, x, y, BUBBLES.minRadius + Math.random() * (BUBBLES.maxRadius - BUBBLES.minRadius));
    }
  }

  spawnEnemies() {
    const count = DIFFICULTIES[this.state.difficulty];
    // Deeper spawn points are more likely (spec/enemy.md).
    const weightedY = () => {
      const depth = Math.pow(Math.random(), 0.62);
      return WORLD.surfaceY + 90 + depth * (WORLD.seabedY - WORLD.surfaceY - 120);
    };
    for (let i = 0; i < count.sharks; i += 1) {
      // The first shark is visible on the starting screen but outside its detection radius.
      const onStartingScreen = i === 0;
      const x = onStartingScreen ? VIEW.width * 0.78 : 430 + Math.random() * (WORLD.width - 500);
      const y = onStartingScreen ? VIEW.height * 0.76 : weightedY();
      this.sharks.push(new SharkEntity(this, x, y));
    }
    for (let i = 0; i < count.urchins; i += 1) this.urchins.push(new UrchinEntity(this, 160 + Math.random() * (WORLD.width - 320)));
  }

  /**
   * Fills the decoration planes parallel to the play plane (none in it). Each row is split into equal
   * slots with one decoration per slot, so neighbours in a row never land on top of each other.
   */
  spawnSeabedDecorations() {
    const start = DECORATION.boatClearanceX;
    const slotWidth = (WORLD.width - DECORATION.horizontalPadding - start) / DECORATION.itemsPerLayer;
    for (const side of [-1, 1]) {
      for (let level = 1; level <= DECORATION.layersPerSide; level += 1) {
        const renderZ = side * level * DECORATION.layerSpacing;
        for (let slot = 0; slot < DECORATION.itemsPerLayer; slot += 1) {
          const kind = DECORATION.kinds[Math.floor(Math.random() * DECORATION.kinds.length)];
          const scalePercent = DECORATION.minScalePercent + Math.random() * (DECORATION.maxScalePercent - DECORATION.minScalePercent);
          const scale = scalePercent / 100;
          const halfWidth = (MODEL_SPECS[kind].meters * PIXELS_PER_METER * scale * DECORATION.footprintFactor) / 2;
          const free = Math.max(0, slotWidth - DECORATION.rowGap - halfWidth * 2);
          const x = start + slot * slotWidth + DECORATION.rowGap / 2 + halfWidth + Math.random() * free;
          new SeabedDecorationEntity(this, kind, x, renderZ, scale, Math.random() * Math.PI * 2);
        }
      }
    }
  }

  /** Playable objects that covering decorations must not hide. */
  coverTargets() {
    return [this.player, ...this.sharks, ...this.urchins, ...this.pickups];
  }

  toggleDebug() {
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
    this.ui.toast(`Debug mod: ${enabled ? "be (orok O2/HP)" : "ki"}`);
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
      this.oxygen.update(dt, stepMs, this.player, { godMode: this.debug.godMode, onDamage: (amount) => this.damage(amount, "Oxigen nelkul", true) });
      this.worldObjects.update(dt, stepMs);
      if (this.controls.consumeFire()) this.player.fireHarpoon();
      this.collisionSystem.update();
      this.checkDock();
      this.state.threatNearby = this.sharks.some((shark) => shark.isChasing);
      this.updateHud();
      this.cameraX = Phaser.Math.Clamp(this.player.x, VIEW.width / 2, WORLD.width - VIEW.width / 2);
      this.cameraY = Phaser.Math.Clamp(this.player.y, VIEW.height / 2, WORLD.height - VIEW.height / 2);
    }
    if (this.terminal) return;
    const depth = Phaser.Math.Clamp((this.player.y - WORLD.surfaceY) / (WORLD.seabedY - WORLD.surfaceY), 0, 1);
    const worldDelta = this.atDock || this.paused ? 0 : dt;
    this.worldView.update(worldDelta, { cameraX: this.cameraX, cameraY: this.cameraY, focusX: this.player.x, focusY: this.player.y, depth });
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

  closeDock() { this.atDock = false; this.state.refillProgress = 0; this.ui.showHud(this.state); }
  openPause() { if (this.atDock || this.paused || this.terminal) return; this.paused = true; this.controls.release(); this.ui.showPause(this.state); }
  closePause() { if (!this.paused) return; this.paused = false; this.ui.showHud(this.state); }
  updateHud() { if (!this.atDock && !this.paused) this.ui.showHud(this.state); }

  damage(amount, reason, ignoreInvulnerability = false) {
    if (this.debug.godMode || this.terminal) return;
    if (!ignoreInvulnerability && this.player.invulnerableMs > 0) return;
    this.state.lives = Math.max(0, this.state.lives - amount);
    this.player.invulnerableMs = PLAYER.invulnerableMs;
    this.ui.toast(`${reason}: -${amount} elet`, true);
    this.updateHud();
    if (this.state.lives <= 0) this.gameOver();
  }

  collect(pickup) {
    this.state.cargo.push({ ...pickup.definition, pickupId: pickup.id });
    pickup.destroy();
    this.pickups = this.pickups.filter((item) => item !== pickup);
    this.ui.toast(`${pickup.definition.name} begyujtve`);
    this.updateHud();
  }

  spawnSpear(x, y, angle) { new SpearEntity(this, x, y, angle); }

  sellCargo() {
    if (!this.state.cargo.length) return;
    this.state.coins += this.state.pendingValue;
    for (const item of this.state.cargo) this.state.delivered.add(item.pickupId);
    this.state.cargo = [];
    this.ui.toast("A rakomany eladva.");
    this.ui.showDock(this.state);
    if (this.state.delivered.size >= this.state.totalTrash) this.completeArea();
  }

  buy(id) {
    const rule = SHOP[id];
    const level = this.state.upgrades[id];
    if (!rule || level >= rule.maxPurchases || this.state.coins < rule.price) return;
    this.state.coins -= rule.price;
    this.state.upgrades[id] += 1;
    if (id === "extraLife") this.state.lives += 1;
    if (id === "harpoon") this.harpoon = new HarpoonEntity(this, this.player);
    this.ui.showDock(this.state);
  }

  completeArea() { this.terminal = true; this.state.isWon = true; this.ui.showWin(this.state); }
  gameOver() { this.terminal = true; this.state.isDead = true; this.audio.play("gameOver", { restart: true }); this.ui.showGameOver(this.state); }

  cleanup() {
    this.controls?.destroy();
    this.controls = null;
    this.worldObjects?.destroyAll();
    this.worldView?.destroy();
    this.worldView = null;
  }
}
