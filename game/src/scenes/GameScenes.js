import Phaser from "phaser";
import { DECORATION, DIFFICULTIES, INITIAL_AREA, OXYGEN, PLAYER, SHOP, VIEW, WORLD } from "../config/tuning.js";
import RunState from "../state/RunState.js";
import ThreeWorld from "../world/ThreeWorld.js";
import WorldObjectRegistry from "../world/WorldObjectRegistry.js";
import CollisionSystem from "../systems/CollisionSystem.js";
import { BubbleEntity, BoatEntity, EnvironmentEntity, HarpoonEntity, PickupEntity, PlayerEntity, SeabedDecorationEntity, SharkEntity, SpearEntity, UrchinEntity } from "../entities/Actors.js";

export class BootScene extends Phaser.Scene {
  constructor() { super("Boot"); }
  create() { this.scene.start("Preload"); }
}

export class PreloadScene extends Phaser.Scene {
  constructor() { super("Preload"); }
  async create() {
    const app = window.oceanCatApp;
    app.ui.showLoading(0, "A viz alatti vilag betoltese");
    const loaded = await app.loadAssets((progress, key, error) => {
      app.ui.showLoading(progress, error ? `Nem sikerult betolteni: ${key}` : `Betoltes: ${key}`);
    });
    app.models = loaded.assets;
    this.scene.start("Menu");
  }
}

export class MenuScene extends Phaser.Scene {
  constructor() { super("Menu"); }
  create() {
    const app = window.oceanCatApp;
    app.audio.play("menu");
    app.ui.showMainMenu(app.audio.settings);
    app.actions.startRun = (settings) => { app.runSettings = settings; this.scene.start("Play", settings); };
    app.actions.returnMenu = () => this.scene.start("Menu");
    app.actions.back = () => app.ui.showMainMenu(app.audio.settings);
  }
}

export class PlayScene extends Phaser.Scene {
  constructor() { super({ key: "Play" }); }

  create(settings = {}) {
    const app = window.oceanCatApp;
    this.state = new RunState(settings);
    this.worldView = new ThreeWorld(document.querySelector("#world-canvas"), app.models);
    this.worldObjects = new WorldObjectRegistry();
    this.collisionSystem = new CollisionSystem(this);
    this.inputState = { up: false, down: false, left: false, right: false, collect: false, fire: false };
    this.atDock = false; this.dockLock = false; this.paused = false; this.terminal = false;
    this.pickups = []; this.sharks = []; this.urchins = []; this.spears = [];
    this.cameraX = VIEW.width / 2; this.cameraY = VIEW.height / 2;
    this.ui = app.ui; this.actions = app.actions; this.audio = app.audio;
    this.ui.showHud(this.state);
    this.environment = new EnvironmentEntity(this);
    this.worldView.attachEnvironment(this.environment);
    this.spawnSeabedDecorations();
    this.boat = new BoatEntity(this, 260, WORLD.surfaceY - 15);
    this.player = new PlayerEntity(this, 300, WORLD.surfaceY + 70);
    this.harpoon = null;
    for (let i = 0; i < 24; i += 1) new BubbleEntity(this, Math.random() * WORLD.columns * VIEW.width, WORLD.surfaceY + 80 + Math.random() * (WORLD.seabedY - WORLD.surfaceY - 100), 2 + Math.random() * 5);
    for (const item of INITIAL_AREA.collectibles) this.pickups.push(new PickupEntity(this, item.itemId, item.x, item.y));
    this.spawnEnemies();
    this.actions.pause = () => this.openPause();
    this.actions.startRun = (nextSettings = { difficulty: this.state.difficulty, controls: this.state.controls }) => {
      this.audio.stopAll();
      this.scene.restart(nextSettings);
    };
    this.actions.resume = () => this.closePause();
    this.actions.closePanel = () => this.closeDock();
    this.actions.sell = () => this.sellCargo();
    this.actions.buy = (item) => this.buy(item);
    this.actions.confirmQuit = () => this.scene.start("Menu");
    this.actions.tutorialStart = () => { this.ui.showHud(this.state); };
    this.actions.skipTutorial = () => { this.ui.showHud(this.state); };
    this.onKeyDown = (event) => this.keyDown(event);
    this.onKeyUp = (event) => this.keyUp(event);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.events.once("shutdown", () => this.cleanup());
    this.events.once("destroy", () => this.cleanup());
    this.ui.showHud(this.state);
    this.audio.play("gameplay");
  }

  spawnEnemies() {
    const count = DIFFICULTIES[this.state.difficulty];
    const weightedY = () => {
      const depth = Math.pow(Math.random(), 0.62);
      return WORLD.surfaceY + 90 + depth * (WORLD.seabedY - WORLD.surfaceY - 120);
    };
    for (let i = 0; i < count.sharks; i += 1) {
      const onStartingScreen = i === 0;
      const x = onStartingScreen ? VIEW.width * 0.78 : 430 + Math.random() * (WORLD.columns * VIEW.width - 500);
      const y = onStartingScreen ? VIEW.height * 0.76 : weightedY();
      this.sharks.push(new SharkEntity(this, x, y));
    }
    for (let i = 0; i < count.urchins; i += 1) this.urchins.push(new UrchinEntity(this, 160 + Math.random() * (WORLD.columns * VIEW.width - 320), WORLD.seabedY - 23));
  }

  spawnSeabedDecorations() {
    const placements = [];
    const worldWidth = WORLD.columns * VIEW.width;
    const definitions = [
      ...Array(DECORATION.rockCount).fill({ kind: "seabedRock" }),
      ...Array(DECORATION.reefCount).fill({ kind: "coralReef" }),
    ];
    for (const definition of definitions) {
      let x = 0;
      for (let attempt = 0; attempt < 80; attempt += 1) {
        x = DECORATION.horizontalPadding + Math.random() * (worldWidth - DECORATION.horizontalPadding * 2);
        const awayFromBoat = x > 470;
        const spaced = placements.every((placement) => Math.abs(placement.x - x) >= DECORATION.minimumSpacing);
        if (awayFromBoat && spaced) break;
      }
      placements.push({ x });
      const renderZ = Math.random() < 0.5 ? DECORATION.backDepth : DECORATION.frontDepth;
      const scalePercent = DECORATION.minScalePercent + Math.random() * (DECORATION.maxScalePercent - DECORATION.minScalePercent);
      const scale = (scalePercent / 100) * DECORATION.scaleMultiplier;
      const rotationY = Math.random() * Math.PI * 2;
      new SeabedDecorationEntity(this, definition.kind, x, renderZ, scale, rotationY);
    }
  }

  keyDown(event) {
    const keys = this.state.controls === "wasd" ? { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" } : { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
    if (event.code === keys.up) this.inputState.up = true;
    if (event.code === keys.down) this.inputState.down = true;
    if (event.code === keys.left) this.inputState.left = true;
    if (event.code === keys.right) this.inputState.right = true;
    if (event.code === "KeyE") this.inputState.collect = true;
    if (event.code === "Space") this.inputState.fire = true;
    if (event.code === "Escape") this.paused ? this.closePause() : this.openPause();
    if (event.code === "F2") {
      event.preventDefault();
      if (event.repeat) return;
      this.collisionSystem.setDebug(!this.collisionSystem.debugEnabled);
      if (this.collisionSystem.debugEnabled) {
        this.state.oxygen = 1;
        this.state.oxygenDamageMs = 0;
        this.state.lives = PLAYER.startLives + this.state.upgrades.extraLife;
        this.player.autoSurface = false;
        this.player.hasSurfaced = false;
        if (this.atDock) this.ui.showDock(this.state);
        else this.updateHud();
      }
      this.ui.toast(`Debug mod: ${this.collisionSystem.debugEnabled ? "be (orok O2/HP)" : "ki"}`);
    }
  }

  keyUp(event) {
    const keys = this.state.controls === "wasd" ? { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" } : { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
    for (const [axis, code] of Object.entries(keys)) if (event.code === code) this.inputState[axis] = false;
    if (event.code === "KeyE") { this.inputState.collect = false; this.player.pickupMs = 0; }
  }

  update(_time, deltaMs) {
    if (!this.worldView || this.terminal) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    if (this.atDock) {
      this.state.refillProgress += dt;
      this.state.oxygen = Math.min(1, this.state.oxygen + dt / OXYGEN.refillSeconds);
      this.state.oxygenDamageMs = 0;
      this.player.hasSurfaced = false;
      this.ui.updateDockOxygen(this.state.oxygen);
    } else if (!this.paused) {
      this.worldObjects.update(dt, deltaMs);
      this.collisionSystem.update();
      this.updateHud();
      this.cameraX = Phaser.Math.Clamp(this.player.x, VIEW.width / 2, WORLD.columns * VIEW.width - VIEW.width / 2);
      this.cameraY = Phaser.Math.Clamp(this.player.y, VIEW.height / 2, WORLD.rows * VIEW.height - VIEW.height / 2);
      this.worldView.update(dt, this.cameraX, this.cameraY);
    } else this.worldView.update(0, this.cameraX, this.cameraY);
  }

  maybeDock() {
    const near = Math.hypot(this.player.x - this.boat.x, this.player.y - this.boat.y) < 190;
    if (!near) this.dockLock = false;
    if (near && !this.dockLock && !this.atDock) { this.atDock = true; this.dockLock = true; this.inputState.collect = false; this.ui.showDock(this.state); }
  }
  closeDock() { this.atDock = false; this.state.refillProgress = 0; this.ui.showHud(this.state); }
  openPause() { if (this.atDock || this.paused || this.terminal) return; this.paused = true; this.ui.showPause(this.state); }
  closePause() { if (!this.paused) return; this.paused = false; this.ui.showHud(this.state); }
  updateHud() { if (!this.atDock && !this.paused) this.ui.showHud(this.state); }
  damage(amount, reason) {
    if (this.collisionSystem.debugEnabled || this.player.invulnerableMs > 0 || this.terminal) return;
    this.state.lives = Math.max(0, this.state.lives - amount); this.player.invulnerableMs = 1000;
    this.ui.toast(`${reason}: -${amount} elet`, true); this.updateHud();
    if (this.state.lives <= 0) this.gameOver();
  }
  spawnSpear(x, y, angle) { const spear = new SpearEntity(this, x, y, angle); this.spears.push(spear); }
  sellCargo() {
    if (!this.state.cargo.length) return;
    this.state.coins += this.state.pendingValue;
    for (const item of this.state.cargo) this.state.delivered.add(item.pickupId);
    this.state.cargo = [];
    this.ui.toast("A rakomany eladva."); this.ui.showDock(this.state);
    if (this.state.delivered.size >= this.state.totalTrash) this.completeArea();
  }
  buy(id) {
    const rule = SHOP[id]; const level = this.state.upgrades[id];
    if (!rule || level >= rule.maxPurchases || this.state.coins < rule.price) return;
    this.state.coins -= rule.price; this.state.upgrades[id] += 1;
    if (id === "extraLife") this.state.lives += 1;
    if (id === "harpoon") this.harpoon = new HarpoonEntity(this, this.player);
    this.ui.showDock(this.state);
  }
  completeArea() { if (this.state.delivered.size < this.state.totalTrash) return; this.terminal = true; this.state.isWon = true; this.ui.showWin(this.state); }
  gameOver() { this.terminal = true; this.state.isDead = true; this.audio.play("gameOver", { restart: true }); this.ui.showGameOver(this.state); }
  cleanup() {
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp);
    this.worldObjects?.destroyAll(); this.worldView?.destroy(); this.worldView = null;
  }
}
