import Phaser from "phaser";

let nextEntityId = 1;

export default class WorldEntity extends Phaser.GameObjects.GameObject {
  constructor(scene, type, x, y, { hitbox = null, visual = null, group = "world", renderZ = 0, collisionEnabled = true } = {}) {
    super(scene, type);
    this.id = nextEntityId++;
    this.x = x;
    this.y = y;
    this.rotation = 0;
    this.visible = true;
    this.active = true;
    this.hitbox = hitbox;
    this.collisionEnabled = collisionEnabled;
    this.visual = visual;
    this.renderZ = renderZ;
    this.collisionGroup = group;
    this.collisionMask = new Set();
    this.registry = scene.worldObjects;
    this.destroyed = false;
    this.registry?.register(this);
    scene.add.existing(this);
    scene.collisionSystem?.attachDebug(this);
  }

  update(_deltaSeconds) {}

  syncVisual() {
    if (!this.visual) return;
    const { x, y, z } = this.scene.worldView.toWorld(this.x, this.y, this.renderZ);
    this.visual.position.set(x, y, z);
    this.visual.rotation.z = -this.rotation;
    if (this.facing) this.visual.scale.x = Math.abs(this.visual.scale.x) * this.facing;
    this.visual.visible = this.visible && this.active;
    if (this.debugShape) this.scene.collisionSystem?.syncDebug(this);
  }

  setHitbox(hitbox) {
    this.hitbox = hitbox;
    this.scene.collisionSystem?.invalidate();
    return this;
  }

  destroy(fromScene = false) {
    if (this.destroyed) return;
    this.destroyed = true;
    this.active = false;
    this.registry?.unregister(this);
    if (this.debugShape) {
      this.scene.worldView?.scene3d.remove(this.debugShape);
      this.debugShape.geometry.dispose(); this.debugShape.material.dispose(); this.debugShape = null;
    }
    this.scene?.worldView?.detachEntity(this);
    super.destroy(fromScene);
  }
}
