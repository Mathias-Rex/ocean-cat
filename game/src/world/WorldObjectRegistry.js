export default class WorldObjectRegistry {
  constructor(scene) {
    this.scene = scene;
    this.objects = new Set();
  }

  register(entity) {
    this.objects.add(entity);
  }

  unregister(entity) {
    this.objects.delete(entity);
  }

  getActive() {
    return [...this.objects].filter((object) => object.active && !object.destroyed);
  }

  update(deltaSeconds, deltaMs = deltaSeconds * 1000) {
    for (const object of this.objects) {
      if (!object.active || object.destroyed) continue;
      object.update(deltaSeconds, deltaMs);
      object.syncVisual();
    }
  }

  destroyAll() {
    for (const object of [...this.objects]) object.destroy(true);
    this.objects.clear();
  }
}
