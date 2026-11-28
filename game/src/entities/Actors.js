import * as THREE from "three";
import WorldEntity from "./WorldEntity.js";
import { DECORATION, ENEMY, ITEM_DEFINITIONS, PLAYER, WORLD, VIEW } from "../config/tuning.js";

const copyHitbox = (box) => ({ ...box });

export class EnvironmentEntity extends WorldEntity {
  constructor(scene) { super(scene, "environment", 0, 0); }
}

export class SeabedDecorationEntity extends WorldEntity {
  constructor(scene, kind, x, renderZ, scale, rotationY) {
    super(scene, `seabed-decoration-${kind}`, x, WORLD.seabedY + DECORATION.seabedOffsetY, {
      renderZ,
      collisionEnabled: false,
      hitbox: null,
      group: "decoration",
    });
    const isReef = kind === "coralReef";
    const model = scene.worldView.makeModel(kind, { scale });
    if (model) {
      scene.worldView.attachEntity(this, model);
    } else {
      scene.worldView.attachBox(this, isReef ? [86, 58, 42] : [48, 42, 32], isReef ? 0xd45c74 : 0x716d62);
    }
    this.visual.rotation.y = rotationY;
  }
}

export class BubbleEntity extends WorldEntity {
  constructor(scene, x, y, radius) {
    super(scene, "bubble", x, y);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), new THREE.MeshBasicMaterial({ color: 0xb7f7ff, transparent: true, opacity: 0.36 }));
    scene.worldView.attachEntity(this, mesh);
    this.speed = 12 + Math.random() * 20;
    this.phase = Math.random() * Math.PI * 2;
  }
  update(dt) {
    this.y -= this.speed * dt;
    if (this.y < WORLD.surfaceY + 10) this.y = WORLD.seabedY - 30;
    this.x += Math.sin(this.scene.state.elapsedSeconds + this.phase) * 8 * dt;
  }
}

export class BoatEntity extends WorldEntity {
  constructor(scene, x, y) {
    super(scene, "boat", x, y, { hitbox: { type: "ellipse", rx: 170, ry: 78 }, group: "boat" });
    this.collisionMask.add("player");
    const boat = scene.worldView.makeModel("ship");
    if (boat) scene.worldView.attachEntity(this, boat);
    else scene.worldView.attachBox(this, [210, 70, 35], 0xe8d9b1);
  }
}

export class PlayerEntity extends WorldEntity {
  constructor(scene, x, y) {
    super(scene, "player", x, y, { hitbox: copyHitbox(PLAYER.collision), group: "player" });
    this.collisionMask.add("shark"); this.collisionMask.add("urchin"); this.collisionMask.add("boat");
    this.facingX = 1; this.aimAngle = 0; this.pickupTarget = null; this.pickupMs = 0;
    this.harpoonCooldown = 0; this.invulnerableMs = 0; this.autoSurface = false; this.hasSurfaced = false;
    this.rotationY = Math.PI / 2;
    const cat = scene.worldView.makeModel("cat", { skinned: true });
    if (cat) {
      cat.rotation.y = this.rotationY;
      scene.worldView.attachEntity(this, cat, "cat");
    }
    else scene.worldView.attachBox(this, [64, 34, 24], 0xe7c8a5);
  }
  update(dt, deltaMs) {
    const state = this.scene.state;
    this.invulnerableMs = Math.max(0, this.invulnerableMs - deltaMs);
    this.harpoonCooldown = Math.max(0, this.harpoonCooldown - deltaMs);
    const input = this.scene.inputState;
    const up = input.up, down = input.down, left = input.left, right = input.right;
    if (up) this.aimAngle = -Math.PI / 2;
    else if (down) this.aimAngle = Math.PI / 2;
    else this.aimAngle = 0;
    const collecting = input.collect;
    if (collecting && this.pickupTarget) {
      this.pickupMs += deltaMs;
      this.scene.ui.setPickupProgress(this.pickupMs / PLAYER.pickupHoldMs, this.pickupTarget.definition.name);
      if (this.pickupMs >= PLAYER.pickupHoldMs) this.collectPickup();
    } else if (!collecting) {
      this.pickupMs = 0;
      this.scene.ui.setPickupProgress(0, "");
    }

    const debugMode = this.scene.collisionSystem.debugEnabled;
    if (debugMode) {
      state.oxygen = 1;
      state.oxygenDamageMs = 0;
      this.autoSurface = false;
      this.hasSurfaced = false;
    } else {
      if (state.oxygen > 0 && !this.scene.atDock) state.oxygen = Math.max(0, state.oxygen - dt / (60 * state.oxygenCapacityMultiplier));
      if (state.oxygen <= 0 && !this.hasSurfaced) this.autoSurface = true;
    }
    if (this.autoSurface) {
      this.faceDirection(0, -1);
      this.y = Math.max(WORLD.surfaceY - 20, this.y - 125 * dt);
      state.oxygenDamageMs += deltaMs;
      while (state.oxygenDamageMs >= 5000) { state.oxygenDamageMs -= 5000; this.scene.damage(0.5, "Oxigen nelkul"); }
      if (this.y <= WORLD.surfaceY - 20) { this.autoSurface = false; this.hasSurfaced = true; state.oxygenDamageMs = 0; }
    } else if (!this.hasSurfaced && !collecting && !this.scene.paused && !this.scene.atDock) {
      let dx = (right ? 1 : 0) - (left ? 1 : 0);
      let dy = (down ? 1 : 0) - (up ? 1 : 0);
      if (dx !== 0 || dy !== 0) this.faceDirection(dx, dy);
      const length = Math.hypot(dx, dy) || 1;
      const speed = PLAYER.speed * (state.upgrades.fins ? PLAYER.finMultiplier : 1);
      this.x += (dx / length) * speed * dt; this.y += (dy / length) * speed * dt;
    } else if (this.hasSurfaced) {
      this.y = Math.min(this.y, WORLD.surfaceY - 20);
      const dx = (right ? 1 : 0) - (left ? 1 : 0);
      if (dx !== 0) this.faceDirection(dx, 0);
      this.x += dx * PLAYER.speed * dt;
    }
    this.x = THREE.MathUtils.clamp(this.x, 60, WORLD.columns * VIEW.width - 60);
    this.y = THREE.MathUtils.clamp(this.y, WORLD.surfaceY - 35, WORLD.seabedY - 15);
    this.pickupTarget = this.findPickup();
    if (this.scene.inputState.fire) { this.scene.inputState.fire = false; this.fireHarpoon(); }
    this.scene.state.elapsedSeconds += dt;
    this.scene.threatNearby = this.scene.sharks.some((shark) => shark.isChasing);
    this.scene.maybeDock();
  }
  faceDirection(dx, dy) {
    if (dx !== 0) this.facingX = Math.sign(dx);
    this.rotationY = dx < 0 ? -Math.PI / 2 : Math.PI / 2;
    const heading = Math.atan2(-dy, dx);
    const horizontalHeading = dx < 0 ? Math.PI : 0;
    const screenNormalRotation = dy === 0 ? 0 : Math.atan2(
      Math.sin(heading - horizontalHeading),
      Math.cos(heading - horizontalHeading),
    );
    this.rotation = -screenNormalRotation;
    if (this.visual) this.visual.rotation.y = this.rotationY;
  }
  findPickup() {
    if (this.scene.state.cargo.length >= this.scene.state.capacity) return null;
    let nearest = null; let distance = 85;
    for (const pickup of this.scene.pickups) {
      if (!pickup.active) continue;
      const d = Math.hypot(this.x - pickup.x, this.y - pickup.y);
      if (d < distance) { nearest = pickup; distance = d; }
    }
    return nearest;
  }
  collectPickup() {
    const pickup = this.pickupTarget;
    if (!pickup?.active) return;
    this.scene.state.cargo.push({ ...pickup.definition, pickupId: pickup.id });
    pickup.collected = true; pickup.destroy(); this.scene.pickups = this.scene.pickups.filter((item) => item !== pickup);
    this.pickupMs = 0; this.scene.ui.toast(`${pickup.definition.name} begyujtve`); this.scene.updateHud();
    if (!this.scene.pickups.length) this.scene.completeArea();
  }
  fireHarpoon() {
    if (!this.scene.state.upgrades.harpoon || this.harpoonCooldown > 0) return;
    this.harpoonCooldown = ENEMY.spear.cooldownMs;
    const angle = this.aimAngle === 0 && this.facingX < 0 ? Math.PI : this.aimAngle;
    this.scene.spawnSpear(this.x + Math.cos(angle) * 45, this.y + Math.sin(angle) * 45, angle);
  }
  onCollision(other) { if (other.collisionGroup === "shark" || other.collisionGroup === "urchin") this.scene.damage(other.collisionGroup === "shark" ? 1 : 0.5, "Ellenseg"); }
}

export class HarpoonEntity extends WorldEntity {
  constructor(scene, player) {
    super(scene, "harpoon", player.x, player.y, { renderZ: player.renderZ + 1 });
    this.player = player;
    const model = scene.worldView.makeModel("harpoon");
    if (model) scene.worldView.attachEntity(this, model);
    else scene.worldView.attachBox(this, [24, 7, 5], 0x9a6543);
  }
  update() {
    const player = this.player;
    const angle = player.aimAngle === 0 && player.facingX < 0 ? Math.PI : player.aimAngle;
    this.x = player.x + Math.cos(angle) * 27;
    this.y = player.y + Math.sin(angle) * 20;
    this.rotation = angle;
    this.visible = this.scene.state.upgrades.harpoon > 0;
  }
}

export class PickupEntity extends WorldEntity {
  constructor(scene, item, x, y) {
    const definition = ITEM_DEFINITIONS.find((entry) => entry.id === item);
    super(scene, `pickup-${item}`, x, y, { hitbox: copyHitbox(definition.collision), group: "pickup" });
    this.definition = { ...definition, shortName: definition.name.slice(0, 9) };
    const model = definition.visual === "box" ? null : scene.worldView.makeModel(item);
    if (model) scene.worldView.attachEntity(this, model);
    else scene.worldView.attachBox(this, definition.box ?? [24, 24, 16], item === "phone" ? 0x262b38 : 0xd7e6e9);
  }
}

export class SharkEntity extends WorldEntity {
  constructor(scene, x, y) {
    super(scene, "shark", x, y, { hitbox: copyHitbox(ENEMY.shark.collision), group: "shark" });
    this.collisionMask.add("player"); this.collisionMask.add("spear");
    this.direction = Math.random() < 0.5 ? -1 : 1; this.stunnedMs = 0; this.isChasing = false;
    const model = scene.worldView.makeModel("shark", { skinned: true });
    if (model) scene.worldView.attachEntity(this, model, "shark");
    else scene.worldView.attachBox(this, [100, 40, 28], 0x536d85);
  }
  update(dt, deltaMs) {
    if (this.stunnedMs > 0) { this.stunnedMs -= deltaMs; return; }
    const player = this.scene.player; const dist = Math.hypot(player.x - this.x, player.y - this.y);
    if (this.isChasing && dist > ENEMY.shark.loseRadius) this.isChasing = false;
    else if (!this.isChasing && dist < ENEMY.shark.detectionRadius) this.isChasing = true;
    if (this.isChasing) {
      const angle = Math.atan2(player.y - this.y, player.x - this.x);
      this.x += Math.cos(angle) * ENEMY.shark.chaseSpeed * dt; this.y += Math.sin(angle) * ENEMY.shark.chaseSpeed * dt;
      this.facing = Math.cos(angle) < 0 ? -1 : 1;
    } else {
      this.x += this.direction * ENEMY.shark.patrolSpeed * dt;
      if (this.x < 40 || this.x > WORLD.columns * VIEW.width - 40) this.direction *= -1;
    }
  }
  stun() { this.stunnedMs = ENEMY.spear.stunMs; }
}

export class UrchinEntity extends WorldEntity {
  constructor(scene, x, y) {
    super(scene, "urchin", x, y, { hitbox: copyHitbox(ENEMY.urchin.collision), group: "urchin" }); this.collisionMask.add("player");
    const model = scene.worldView.makeModel("urchin");
    if (model) scene.worldView.attachEntity(this, model, "urchin");
    else scene.worldView.attachBox(this, [38, 38, 38], 0x756584);
  }
  update(dt) { this.x += Math.sin(this.scene.state.elapsedSeconds * 0.5 + this.id) * ENEMY.urchin.speed * dt; }
}

export class SpearEntity extends WorldEntity {
  constructor(scene, x, y, angle) {
    super(scene, "spear", x, y, { hitbox: copyHitbox(ENEMY.spear.collision), group: "spear" });
    this.collisionMask.add("shark"); this.angle = angle; this.rotation = angle; this.travelled = 0;
    const model = scene.worldView.makeModel("harpoonSpear");
    if (model) scene.worldView.attachEntity(this, model);
    else scene.worldView.attachBox(this, [52, 7, 7], 0xffd47a);
  }
  update(dt) {
    const distance = ENEMY.spear.speed * dt; this.x += Math.cos(this.angle) * distance; this.y += Math.sin(this.angle) * distance; this.travelled += distance;
    if (this.travelled >= ENEMY.spear.range) this.destroy();
  }
  onCollision(other) { if (other.collisionGroup === "shark") { other.stun(); this.destroy(); } }
}
