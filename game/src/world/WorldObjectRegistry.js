export default class WorldObjectRegistry {
  constructor() {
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
    for (const object of [...this.objects]) {
      if (!object.active || object.destroyed) continue;
      object.update(deltaSeconds, deltaMs);
      // An entity may destroy itself during update (e.g. a spear at max range).
      if (!object.destroyed) object.syncVisual();
    }
  }

  syncAll() {
    for (const object of this.objects) if (!object.destroyed) object.syncVisual();
  }

  destroyAll() {
    for (const object of [...this.objects]) object.destroy(true);
    this.objects.clear();
  }
}
