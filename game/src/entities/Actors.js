import * as THREE from "three";
import WorldEntity from "./WorldEntity.js";
import SwimOrientation from "./SwimOrientation.js";
import {
  BOAT,
  BUBBLES,
  DECORATION,
  ENEMY,
  MODEL_SPECS,
  PIXELS_PER_METER,
  PLAYER,
  PLAYER_CHARACTERS,
  WORLD,
} from "../config/tuning.js";
import { createPickupDefinition } from "../state/items.js";
import { TEXT } from "../i18n/index.js";
import { seabedHeight } from "../world/OceanEnvironment.js";

const copyHitbox = (box) => ({ ...box });
const DECORATION_FALLBACK_COLORS = {
  coralReef: 0xd45c74,
  seabedRock: 0x716d62,
  seabedStones: 0x8a8578,
  seabedCliff: 0x5d5a52,
};
const horizontalHeading = (facingX) => (facingX < 0 ? Math.PI : 0);
const clampX = (x) => THREE.MathUtils.clamp(x, WORLD.edgePadding, WORLD.width - WORLD.edgePadding);

class FlatSpriteSwimOrientation extends SwimOrientation {
  apply(visual) {
    const horizontal = Math.cos(this.heading);
    const facingLeft =
      Math.abs(horizontal) < 0.05 ? (visual.userData.facingLeft ?? false) : horizontal < 0;
    visual.userData.facingLeft = facingLeft;
    const baseHeading = facingLeft ? Math.PI : 0;
    const relativeHeading = Math.atan2(
      Math.sin(this.heading - baseHeading),
      Math.cos(this.heading - baseHeading),
    );
    visual.rotation.set(0, 0, -relativeHeading);
    visual.scale.x = (facingLeft ? -1 : 1) * visual.userData.spriteScaleX;
  }
}

/** Phaser-side owner of the procedural environment (seabed, surface, sky); ThreeWorld renders it. */
export class EnvironmentEntity extends WorldEntity {
  constructor(scene) {
    super(scene, "environment", 0, 0, { collisionEnabled: false });
  }
}

export class SeabedDecorationEntity extends WorldEntity {
  constructor(scene, kind, x, renderZ, scale, rotationY, shade = 1) {
    // Stand on the dunes of this plane: the seabed is higher or lower than WORLD.seabedY away from z = 0.
    const groundY = WORLD.seabedY - seabedHeight(x - WORLD.width / 2, renderZ);
    super(scene, `seabed-decoration-${kind}`, x, groundY + DECORATION.seabedOffsetY, {
      renderZ,
      collisionEnabled: false,
      hitbox: null,
      group: "decoration",
    });
    // Placeholder box (used only if the model failed to load) sized like the real model.
    const size = MODEL_SPECS[kind].meters * PIXELS_PER_METER * scale;
    const color = DECORATION_FALLBACK_COLORS[kind] ?? 0x716d62;
    scene.worldView.attachModelOrBox(this, kind, [size, size * 0.6, size * 0.7], color, { scale });
    this.visual.rotation.y = rotationY;
    if (shade !== 1) this.applyShade(shade);
    this.opacity = 1;
    // Decorations in front of the play plane cover it; they fade when something playable is behind them.
    this.covers = renderZ > 0;
    if (this.covers) this.prepareCoverFade(scene);
  }

  /** Darkens this copy (its materials are per-instance clones): far planes recede into the gloom. */
  applyShade(shade) {
    this.visual.traverse((child) => {
      for (const material of Array.isArray(child.material) ? child.material : child.material ? [child.material] : []) {
        material.color?.multiplyScalar(shade);
      }
    });
  }

  prepareCoverFade(scene) {
    this.visual.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(this.visual).getSize(new THREE.Vector3());
    this.halfWidth = size.x / 2;
    this.halfHeight = size.y / 2;
    // The pivot is the model's base, so the visual centre is half a height above the entity's y.
    this.centerOffsetY = -this.halfHeight;
    // A plane closer to the camera is magnified around the screen centre.
    const distance = scene.worldView.camera.position.z;
    this.projection = distance / (distance - this.renderZ);
    this.materials = [];
    this.visual.traverse((child) => {
      if (!child.material) return;
      for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
        material.transparent = true;
        this.materials.push(material);
      }
    });
  }

  coversAny(targets) {
    const scene = this.scene;
    const p = this.projection;
    const screenX = scene.cameraX + (this.x - scene.cameraX) * p;
    const screenY = scene.cameraY + (this.y + this.centerOffsetY - scene.cameraY) * p;
    return targets.some((target) => {
      if (!target?.active || target.destroyed) return false;
      const reach = target.hitbox
        ? Math.max(target.hitbox.rx ?? target.hitbox.radius, target.hitbox.ry ?? target.hitbox.radius)
        : 0;
      return (
        Math.abs(target.x - screenX) < this.halfWidth * p + reach &&
        Math.abs(target.y - screenY) < this.halfHeight * p + reach
      );
    });
  }

  update(dt) {
    if (!this.covers) return;
    const target = this.coversAny(this.scene.coverTargets()) ? DECORATION.coverOpacity : 1;
    const step = DECORATION.coverFadeRate * dt;
    this.opacity =
      Math.abs(target - this.opacity) <= step ? target : this.opacity + Math.sign(target - this.opacity) * step;
    for (const material of this.materials) material.opacity = this.opacity;
  }
}

export class BubbleEntity extends WorldEntity {
  constructor(scene, x, y, radius) {
    super(scene, "bubble", x, y, { collisionEnabled: false });
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xb7f7ff, transparent: true, opacity: 0.36 }),
    );
    mesh.userData.generatedGeometry = true;
    scene.worldView.attachEntity(this, mesh);
    this.speed = BUBBLES.minSpeed + Math.random() * (BUBBLES.maxSpeed - BUBBLES.minSpeed);
    this.phase = Math.random() * Math.PI * 2;
  }
  update(dt) {
    this.y -= this.speed * dt;
    if (this.y < WORLD.surfaceY + 10) this.y = WORLD.seabedY - 30;
    this.x += Math.sin(this.scene.state.elapsedSeconds + this.phase) * BUBBLES.sway * dt;
  }
}

/** The boat floats at the surface; its hitbox is the docking zone. */
export class BoatEntity extends WorldEntity {
  constructor(scene, x, waterlineY) {
    super(scene, "boat", x, waterlineY + BOAT.draft, {
      hitbox: copyHitbox(BOAT.collision),
      group: "boat",
      collisionEnabled: false,
    });
    this.baseY = this.y;
    scene.worldView.attachModelOrBox(this, "ship", [500, 150, 60], 0xe8d9b1);
  }
  update() {
    const t = this.scene.state.elapsedSeconds;
    this.y = this.baseY + Math.sin(t * BOAT.bob.speed) * BOAT.bob.amplitude;
    this.rotation = Math.sin(t * BOAT.bob.rollSpeed) * BOAT.bob.rollAmplitude;
  }
}

export class PlayerEntity extends WorldEntity {
  constructor(scene, x, y, { modelKey = PLAYER_CHARACTERS[scene.state.character]?.modelKey ?? "cat", deferVisual = false, renderZ = 0 } = {}) {
    super(scene, "player", x, y, { hitbox: copyHitbox(PLAYER.collision), group: "player", renderZ });
    this.collisionMask.add("shark");
    this.collisionMask.add("urchin");
    this.facingX = 1;
    // Harpoon aim relative to the facing direction: negative is up, positive is down (±PLAYER.maxAimRadians).
    this.aimOffset = 0;
    this.pickupTarget = null;
    this.pickupMs = 0;
    this.collectLocked = false;
    this.harpoonCooldown = 0;
    this.invulnerableMs = 0;
    this.autoSurface = false;
    this.hasSurfaced = false;
    this.orientation = new SwimOrientation(0);
    if (!deferVisual) scene.worldView.attachModelOrBox(this, modelKey, [132, 57, 40], 0xe7c8a5);
  }

  /** Screen-space aim of the harpoon: the aim offset mirrored to the side the cat faces. */
  get aimHeading() {
    return this.facingX < 0 ? Math.PI - this.aimOffset : this.aimOffset;
  }

  update(dt, deltaMs) {
    const scene = this.scene;
    const input = scene.controls.state;
    this.invulnerableMs = Math.max(0, this.invulnerableMs - deltaMs);
    this.harpoonCooldown = Math.max(0, this.harpoonCooldown - deltaMs);
    // Up/down turn the aim continuously within ±90° of the head (spec/controls.md); it stays when released.
    const aimInput = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    this.aimOffset = THREE.MathUtils.clamp(
      this.aimOffset + aimInput * PLAYER.aimRate * dt,
      -PLAYER.maxAimRadians,
      PLAYER.maxAimRadians,
    );

    const collecting = input.collect;
    // After a pickup, E must be released before the next item can be collected (spec/szemet.md).
    if (!collecting) this.collectLocked = false;
    if (collecting && this.pickupTarget && !this.collectLocked) {
      this.pickupMs += deltaMs;
      scene.ui.setPickupProgress(this.pickupMs / PLAYER.pickupHoldMs, this.pickupTarget.definition.name);
      if (this.pickupMs >= PLAYER.pickupHoldMs) this.collectPickup();
    } else {
      // Not collecting, no target, or waiting for E to be released: the progress popup is hidden.
      this.pickupMs = 0;
      scene.ui.setPickupProgress(0, "");
    }

    const surfaceLimit = WORLD.surfaceY - PLAYER.surfaceClearance;
    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let moveX = 0;
    let moveY = 0;
    if (this.autoSurface) {
      moveY = -1;
      this.y = Math.max(surfaceLimit, this.y - PLAYER.autoSurfaceSpeed * dt);
      if (this.y <= surfaceLimit) {
        this.autoSurface = false;
        this.hasSurfaced = true;
      }
    } else if (this.hasSurfaced) {
      // Out of oxygen: the cat can only paddle along the surface back to the boat.
      this.y = Math.min(this.y, surfaceLimit);
      moveX = dx;
      this.x += dx * PLAYER.surfaceSpeed * dt;
    } else if (!collecting) {
      moveX = dx;
      moveY = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      const length = Math.hypot(moveX, moveY) || 1;
      const speed = PLAYER.speed * (scene.state.upgrades.fins ? PLAYER.finMultiplier : 1);
      this.x += (moveX / length) * speed * dt;
      this.y += (moveY / length) * speed * dt;
    }

    if (moveX !== 0) this.facingX = Math.sign(moveX);
    const swimming = moveX !== 0 || moveY !== 0;
    this.orientation.update(dt, swimming ? Math.atan2(moveY, moveX) : horizontalHeading(this.facingX));

    this.x = clampX(this.x);
    // Swimming keeps the cat in the water; only an out-of-oxygen cat floats up to the surface line.
    const atSurface = this.autoSurface || this.hasSurfaced;
    const topY = atSurface ? surfaceLimit : WORLD.surfaceY + PLAYER.swimTopBelowSurface;
    this.y = THREE.MathUtils.clamp(this.y, topY, WORLD.seabedY - PLAYER.bottomClearance);
    // Blink while invulnerable after a hit (spec/cat.md).
    this.visible = this.invulnerableMs <= 0 || Math.floor(this.invulnerableMs / 100) % 2 === 0;
    this.pickupTarget = this.findPickup();
  }

  findPickup() {
    const state = this.scene.state;
    if (state.cargo.length >= state.capacity) return null;
    let nearest = null;
    let distance = PLAYER.pickupRadius;
    for (const pickup of this.scene.pickups) {
      if (!pickup.active) continue;
      const d = Math.hypot(this.x - pickup.x, this.y - pickup.y);
      if (d < distance) {
        nearest = pickup;
        distance = d;
      }
    }
    return nearest;
  }

  collectPickup() {
    const pickup = this.pickupTarget;
    if (!pickup?.active) return;
    this.scene.collect(pickup);
    this.pickupMs = 0;
    this.pickupTarget = null;
    this.collectLocked = true;
    // The popup disappears right away when the pickup succeeds, even while E is still held.
    this.scene.ui.setPickupProgress(0, "");
  }

  fireHarpoon() {
    if (!this.scene.state.upgrades.harpoon || this.harpoonCooldown > 0) return;
    this.harpoonCooldown = ENEMY.spear.cooldownMs;
    const angle = this.aimHeading;
    this.scene.spawnSpear(
      this.x + Math.cos(angle) * PLAYER.spearSpawnOffset,
      this.y + Math.sin(angle) * PLAYER.spearSpawnOffset,
      angle,
    );
  }

  onCollision(other) {
    if (other.collisionGroup === "shark") this.scene.damage(ENEMY.shark.damageLives, TEXT.damage.shark);
    if (other.collisionGroup === "urchin") this.scene.damage(ENEMY.urchin.damageLives, TEXT.damage.urchin);
  }
}

/** 2D drawing variant: shares movement, collection and collision rules with the rigged 3D player. */
export class SpritePlayerEntity extends PlayerEntity {
  constructor(scene, x, y, texture) {
    super(scene, x, y, { deferVisual: true, renderZ: 5 });
    if (scene.worldView.attachSprite(this, texture, 132)) {
      this.orientation = new FlatSpriteSwimOrientation(0);
      return;
    }
    // Keep the run playable if the optional PNG could not be loaded.
    this.orientation = new SwimOrientation(0);
    scene.worldView.attachModelOrBox(this, PLAYER_CHARACTERS.classic.modelKey, [132, 57, 40], 0xe7c8a5);
  }
}

export class HarpoonEntity extends WorldEntity {
  constructor(scene, player) {
    super(scene, "harpoon", player.x, player.y, { renderZ: player.renderZ + 1, collisionEnabled: false });
    this.player = player;
    this.orientation = new SwimOrientation(player.aimHeading);
    scene.worldView.attachModelOrBox(this, "harpoon", [44, 14, 6], 0x9a6543);
    this.addAimLine();
  }

  /** Thin aiming line along the harpoon's +X axis; it turns with the harpoon's orientation. */
  addAimLine() {
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(24, 0, 0),
      new THREE.Vector3(24 + PLAYER.aimLineLength, 0, 0),
    ]);
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.45 }),
    );
    line.userData.generatedGeometry = true;
    this.visual?.add(line);
  }
  update(dt) {
    const player = this.player;
    this.orientation.update(dt, player.aimHeading);
    this.x = player.x + Math.cos(this.orientation.heading) * PLAYER.harpoonOffset;
    this.y = player.y + Math.sin(this.orientation.heading) * PLAYER.harpoonOffset;
    this.visible = this.scene.state.upgrades.harpoon > 0 && player.visible;
  }
}

export class PickupEntity extends WorldEntity {
  /** @param {{itemId: string, x: number, y: number, contents?: string[], countsTowardClean?: boolean}} entry */
  constructor(scene, entry) {
    const definition = createPickupDefinition(entry);
    super(scene, `pickup-${entry.itemId}`, entry.x, entry.y, {
      hitbox: copyHitbox(definition.collision),
      group: "pickup",
      collisionEnabled: false,
    });
    this.definition = definition;
    this.itemId = entry.itemId;
    this.countsTowardClean = entry.countsTowardClean !== false;
    const { rx, ry } = definition.collision;
    scene.worldView.attachModelOrBox(this, entry.itemId, [rx * 2, ry * 2, Math.min(rx, ry)], 0xd7e6e9);
  }
}

export class SharkEntity extends WorldEntity {
  /**
   * @param {{patrolBounds?: {minX: number, maxX: number}}} [options] patrol turning points; defaults to the
   *   world edges. The menu backdrop narrows them to the visible starting screen.
   */
  constructor(scene, x, y, { patrolBounds = null } = {}) {
    super(scene, "shark", x, y, { hitbox: copyHitbox(ENEMY.shark.collision), group: "shark" });
    this.patrolBounds = patrolBounds ?? { minX: WORLD.edgePadding, maxX: WORLD.width - WORLD.edgePadding };
    this.collisionMask.add("player");
    this.collisionMask.add("spear");
    this.direction = Math.random() < 0.5 ? -1 : 1;
    this.stunnedMs = 0;
    this.biteMs = 0;
    this.retreatMs = 0;
    this.isChasing = false;
    this.orientation = new SwimOrientation(horizontalHeading(this.direction));
    scene.worldView.attachModelOrBox(this, "shark", [312, 70, 50], 0x536d85);
  }

  update(dt, deltaMs) {
    const shark = ENEMY.shark;
    const player = this.scene.player;
    if (this.stunnedMs > 0) {
      this.stunnedMs -= deltaMs;
      if (this.stunnedMs <= 0) this.world.setAnimationSpeed(this, 1);
      this.orientation.update(dt, this.orientation.heading);
      return;
    }
    let heading = this.orientation.heading;
    if (this.biteMs > 0) {
      // Bite: lunge along the current heading while the jaw clip runs fast (spec/enemy.md).
      this.biteMs -= deltaMs;
      this.x += Math.cos(heading) * shark.bite.lungeSpeed * dt;
      this.y += Math.sin(heading) * shark.bite.lungeSpeed * dt;
      if (this.biteMs <= 0) this.world.setAnimationSpeed(this, 1);
    } else if (this.retreatMs > 0) {
      // After a bite the shark backs off so it does not stay glued to the cat.
      this.retreatMs -= deltaMs;
      heading = Math.atan2(this.y - player.y, this.x - player.x);
      this.x += Math.cos(heading) * shark.patrolSpeed * dt;
      this.y += Math.sin(heading) * shark.patrolSpeed * dt;
      this.direction = Math.cos(heading) < 0 ? -1 : 1;
    } else {
      // Without a cat (menu backdrop) the shark only patrols.
      const dist = player ? Math.hypot(player.x - this.x, player.y - this.y) : Infinity;
      if (this.isChasing && dist > shark.loseRadius) this.isChasing = false;
      else if (!this.isChasing && dist < shark.detectionRadius) this.isChasing = true;
      if (this.isChasing) {
        heading = Math.atan2(player.y - this.y, player.x - this.x);
        this.x += Math.cos(heading) * shark.chaseSpeed * dt;
        this.y += Math.sin(heading) * shark.chaseSpeed * dt;
        this.direction = Math.cos(heading) < 0 ? -1 : 1;
      } else {
        this.x += this.direction * shark.patrolSpeed * dt;
        if (this.x <= this.patrolBounds.minX) this.direction = 1;
        if (this.x >= this.patrolBounds.maxX) this.direction = -1;
        heading = horizontalHeading(this.direction);
      }
    }
    this.x = clampX(this.x);
    this.y = THREE.MathUtils.clamp(this.y, WORLD.surfaceY + shark.verticalMargin, WORLD.seabedY - shark.verticalMargin);
    this.orientation.update(dt, heading);
  }

  onCollision(other) {
    if (other.collisionGroup === "player" && this.stunnedMs <= 0) this.bite();
  }

  bite() {
    const bite = ENEMY.shark.bite;
    this.biteMs = bite.durationMs;
    this.retreatMs = bite.retreatMs;
    this.isChasing = false;
    this.world.setAnimationSpeed(this, bite.animationSpeed);
  }

  stun() {
    this.stunnedMs = ENEMY.spear.stunMs;
    this.biteMs = 0;
    this.isChasing = false;
    this.world.setAnimationSpeed(this, 0.2);
  }
}

export class UrchinEntity extends WorldEntity {
  constructor(scene, x) {
    super(scene, "urchin", x, WORLD.seabedY - ENEMY.urchin.seabedOffset, {
      hitbox: copyHitbox(ENEMY.urchin.collision),
      group: "urchin",
    });
    this.collisionMask.add("player");
    scene.worldView.attachModelOrBox(this, "urchin", [33, 14, 33], 0x756584);
  }
  update(dt) {
    this.x = clampX(this.x + Math.sin(this.scene.state.elapsedSeconds * 0.5 + this.id) * ENEMY.urchin.speed * dt);
  }
}

export class SpearEntity extends WorldEntity {
  constructor(scene, x, y, angle) {
    super(scene, "spear", x, y, { hitbox: copyHitbox(ENEMY.spear.collision), group: "spear" });
    this.collisionMask.add("shark");
    this.angle = angle;
    this.travelled = 0;
    this.orientation = new SwimOrientation();
    this.orientation.snap(angle);
    scene.worldView.attachModelOrBox(this, "harpoonSpear", [41, 4, 4], 0xffd47a);
  }
  update(dt) {
    const distance = ENEMY.spear.speed * dt;
    this.x += Math.cos(this.angle) * distance;
    this.y += Math.sin(this.angle) * distance;
    this.travelled += distance;
    if (this.travelled >= ENEMY.spear.range) this.destroy();
  }
  onCollision(other) {
    if (other.collisionGroup !== "shark") return;
    other.stun();
    this.destroy();
  }
}
