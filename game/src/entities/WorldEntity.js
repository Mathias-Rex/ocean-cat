import Phaser from "phaser";

let nextEntityId = 1;

/**
 * Base class for every gameplay object. Simulation happens on the Phaser object in the 2D play plane;
 * the Three.js `visual` only mirrors it. World and collision services are captured at construction so
 * cleanup still works after Phaser has detached the object from its scene.
 */
export default class WorldEntity extends Phaser.GameObjects.GameObject {
  constructor(scene, type, x, y, { hitbox = null, group = "world", renderZ = 0, collisionEnabled = true } = {}) {
    super(scene, type);
    this.id = nextEntityId++;
    this.x = x;
    this.y = y;
    this.rotation = 0;
    this.visible = true;
    this.active = true;
    this.hitbox = hitbox;
    this.collisionEnabled = collisionEnabled;
    this.visual = null;
    this.orientation = null;
    this.renderZ = renderZ;
    this.collisionGroup = group;
    this.collisionMask = new Set();
    this.destroyed = false;
    this.world = scene.worldView;
    this.collision = scene.collisionSystem;
    this.registry = scene.worldObjects;
    this.registry?.register(this);
    scene.add.existing(this);
  }

  update(_deltaSeconds, _deltaMs) {}

  syncVisual() {
    if (this.destroyed) return;
    if (this.visual) {
      const { x, y, z } = this.world.toWorld(this.x, this.y, this.renderZ);
      this.visual.position.set(x, y, z);
      if (this.orientation) this.orientation.apply(this.visual);
      else this.visual.rotation.z = -this.rotation;
      this.visual.visible = this.visible && this.active;
    }
    this.collision?.syncDebug(this);
  }

  /** The hitbox turns with the model around the screen normal: swimmers by heading, others by rotation. */
  get hitboxAngle() {
    return this.orientation ? this.orientation.heading : this.rotation;
  }

  /** True while a swimmer is rolled belly-down toward the left, which mirrors its vertical hitbox offset. */
  get hitboxMirrored() {
    return this.orientation ? Math.cos(this.orientation.roll) < 0 : false;
  }

  setHitbox(hitbox) {
    this.hitbox = hitbox;
    return this;
  }

  destroy(fromScene = false) {
    if (this.destroyed) return;
    this.destroyed = true;
    this.active = false;
    this.registry?.unregister(this);
    this.collision?.detachDebug(this);
    this.world?.detachEntity(this);
    this.visual = null;
    super.destroy(fromScene);
  }
}
