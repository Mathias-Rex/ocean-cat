import * as THREE from "three";

const OUTLINE_SEGMENTS = 48;
const OUTLINE_Z = 4;

function extents(hitbox) {
  if (hitbox.type === "circle") return { rx: hitbox.radius, ry: hitbox.radius };
  return { rx: hitbox.rx, ry: hitbox.ry };
}

const BOUNDARY_SAMPLES = 32;

/**
 * World-space pose of an entity's hitbox. The ellipse turns with the model around the screen normal
 * (`hitboxAngle`), and its offset follows the model, including the belly-down roll (`hitboxMirrored`).
 */
export function hitboxPose(entity) {
  const hitbox = entity.hitbox;
  const angle = entity.hitboxAngle ?? 0;
  const offsetX = hitbox.offsetX ?? 0;
  const offsetY = (hitbox.offsetY ?? 0) * (entity.hitboxMirrored ? -1 : 1);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: entity.x + offsetX * cos - offsetY * sin,
    y: entity.y + offsetX * sin + offsetY * cos,
    angle,
    cos,
    sin,
    ...extents(hitbox),
  };
}

function insideEllipse(x, y, pose) {
  const dx = x - pose.x;
  const dy = y - pose.y;
  const localX = dx * pose.cos + dy * pose.sin;
  const localY = -dx * pose.sin + dy * pose.cos;
  return (localX * localX) / (pose.rx * pose.rx) + (localY * localY) / (pose.ry * pose.ry) <= 1;
}

function boundaryTouches(pose, other) {
  for (let i = 0; i < BOUNDARY_SAMPLES; i += 1) {
    const t = (i / BOUNDARY_SAMPLES) * Math.PI * 2;
    const localX = Math.cos(t) * pose.rx;
    const localY = Math.sin(t) * pose.ry;
    if (
      insideEllipse(
        pose.x + localX * pose.cos - localY * pose.sin,
        pose.y + localX * pose.sin + localY * pose.cos,
        other,
      )
    )
      return true;
  }
  return false;
}

/**
 * Overlap of two rotated ellipses (circles are ellipses with equal radii). After a bounding-circle
 * rejection, it tests whether either centre lies inside the other ellipse or any sampled boundary point
 * of one lies inside the other. Grazing contacts thinner than the sample spacing can be missed.
 */
export function hitboxesOverlap(a, b) {
  if (!a?.hitbox || !b?.hitbox) return false;
  const pa = hitboxPose(a);
  const pb = hitboxPose(b);
  const dx = pa.x - pb.x;
  const dy = pa.y - pb.y;
  const reach = Math.max(pa.rx, pa.ry) + Math.max(pb.rx, pb.ry);
  if (dx * dx + dy * dy > reach * reach) return false;
  if (a.hitbox.type === "circle" && b.hitbox.type === "circle") {
    const radius = pa.rx + pb.rx;
    return dx * dx + dy * dy <= radius * radius;
  }
  return (
    insideEllipse(pa.x, pa.y, pb) || insideEllipse(pb.x, pb.y, pa) || boundaryTouches(pa, pb) || boundaryTouches(pb, pa)
  );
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
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.95,
    depthTest: false,
    fog: false,
  });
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
    const pose = hitboxPose(entity);
    const mapped = this.worldView.toWorld(pose.x, pose.y, OUTLINE_Z);
    entity.debugShape.position.set(mapped.x, mapped.y, mapped.z);
    // Game-plane angles turn clockwise on screen (y down), Three.js angles counter-clockwise.
    entity.debugShape.rotation.z = -pose.angle;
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
