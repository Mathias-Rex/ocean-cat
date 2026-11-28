import * as THREE from "three";

const OUTLINE_SEGMENTS = 48;
const OUTLINE_Z = 4;

function extents(hitbox) {
  if (hitbox.type === "circle") return { rx: hitbox.radius, ry: hitbox.radius };
  return { rx: hitbox.rx, ry: hitbox.ry };
}

function hitboxCenter(entity) {
  return { x: entity.x + (entity.hitbox.offsetX ?? 0), y: entity.y + (entity.hitbox.offsetY ?? 0) };
}

export function hitboxesOverlap(a, b) {
  if (!a?.hitbox || !b?.hitbox) return false;
  const ac = hitboxCenter(a);
  const bc = hitboxCenter(b);
  const dx = ac.x - bc.x;
  const dy = ac.y - bc.y;

  if (a.hitbox.type === "circle" && b.hitbox.type === "circle") {
    const radius = a.hitbox.radius + b.hitbox.radius;
    return dx * dx + dy * dy <= radius * radius;
  }

  // Axis-aligned ellipse overlap using the summed radii as a small, stable 2D proxy.
  const ae = extents(a.hitbox);
  const be = extents(b.hitbox);
  const rx = ae.rx + be.rx;
  const ry = ae.ry + be.ry;
  return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
}

// Outline geometry is built around the origin and moved with `position`, so its bounding sphere stays
// valid and the outline is never frustum-culled away from its entity.
function makeOutline(hitbox, color) {
  const { rx, ry } = extents(hitbox);
  const points = [];
  for (let i = 0; i < OUTLINE_SEGMENTS; i += 1) {
    const angle = (i / OUTLINE_SEGMENTS) * Math.PI * 2;
    // Game-plane Y points down, Three.js Y points up.
    points.push(new THREE.Vector3(Math.cos(angle) * rx, -Math.sin(angle) * ry, 0));
  }
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, fog: false });
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), material);
  line.renderOrder = 10000;
  line.userData.hitboxKey = `${hitbox.type}:${rx}:${ry}`;
  return line;
}

export default class CollisionSystem {
  constructor(worldView, registry, { showHitboxes = false } = {}) {
    this.worldView = worldView;
    this.registry = registry;
    this.showHitboxes = showHitboxes;
    this.collidingPairs = new Set();
  }

  setShowHitboxes(enabled) {
    this.showHitboxes = enabled;
    if (!enabled) for (const entity of this.registry.getActive()) this.detachDebug(entity);
    else for (const entity of this.registry.getActive()) this.syncDebug(entity);
  }

  syncDebug(entity) {
    if (!this.showHitboxes || !entity.hitbox || !entity.active) {
      this.detachDebug(entity);
      return;
    }
    const { rx, ry } = extents(entity.hitbox);
    if (entity.debugShape?.userData.hitboxKey !== `${entity.hitbox.type}:${rx}:${ry}`) {
      this.detachDebug(entity);
      entity.debugShape = makeOutline(entity.hitbox, entity.debugColor ?? 0x5af1c0);
      this.worldView.scene3d.add(entity.debugShape);
    }
    const center = hitboxCenter(entity);
    const mapped = this.worldView.toWorld(center.x, center.y, OUTLINE_Z);
    entity.debugShape.position.set(mapped.x, mapped.y, mapped.z);
  }

  detachDebug(entity) {
    if (!entity.debugShape) return;
    entity.debugShape.removeFromParent();
    entity.debugShape.geometry.dispose();
    entity.debugShape.material.dispose();
    entity.debugShape = null;
  }

  update() {
    const entities = this.registry.getActive().filter((entity) => entity.collisionEnabled && entity.hitbox);
    const nextPairs = new Set();

    for (let i = 0; i < entities.length; i += 1) {
      const a = entities[i];
      for (let j = i + 1; j < entities.length; j += 1) {
        const b = entities[j];
        if (!a.active || !b.active || a.destroyed || b.destroyed) continue;
        if (a.collisionGroup === b.collisionGroup) continue;
        if (!a.collisionMask.has(b.collisionGroup) && !b.collisionMask.has(a.collisionGroup)) continue;
        if (!hitboxesOverlap(a, b)) continue;
        const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
        nextPairs.add(key);
        // Collisions fire once on contact; staying in contact does not repeat the event.
        if (!this.collidingPairs.has(key)) {
          a.onCollision?.(b);
          b.onCollision?.(a);
        }
      }
    }

    this.collidingPairs = nextPairs;
  }
}
