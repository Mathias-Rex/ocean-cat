import * as THREE from "three";
import { DEBUG } from "../config/tuning.js";

function extents(hitbox) {
  if (!hitbox) return null;
  if (hitbox.type === "circle") return { rx: hitbox.radius, ry: hitbox.radius };
  return { rx: hitbox.rx, ry: hitbox.ry };
}

export function hitboxesOverlap(a, b) {
  if (!a?.hitbox || !b?.hitbox) return false;
  const ah = a.hitbox;
  const bh = b.hitbox;
  const acx = a.x + (ah.offsetX ?? 0);
  const acy = a.y + (ah.offsetY ?? 0);
  const bcx = b.x + (bh.offsetX ?? 0);
  const bcy = b.y + (bh.offsetY ?? 0);
  const dx = acx - bcx;
  const dy = acy - bcy;

  if (ah.type === "circle" && bh.type === "circle") {
    const radius = ah.radius + bh.radius;
    return dx * dx + dy * dy <= radius * radius;
  }

  // Axis-aligned ellipse overlap using the summed radii as a small, stable 2D proxy.
  const ae = extents(ah);
  const be = extents(bh);
  const rx = ae.rx + be.rx;
  const ry = ae.ry + be.ry;
  return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
}

function makeOutline(entity, worldView) {
  const hitbox = entity.hitbox;
  const count = 48;
  const points = [];
  const rx = hitbox.type === "circle" ? hitbox.radius : hitbox.rx;
  const ry = hitbox.type === "circle" ? hitbox.radius : hitbox.ry;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const px = entity.x + (hitbox.offsetX ?? 0) + Math.cos(angle) * rx;
    const py = entity.y + (hitbox.offsetY ?? 0) + Math.sin(angle) * ry;
    const mapped = worldView.toWorld(px, py, 4);
    points.push(new THREE.Vector3(mapped.x, mapped.y, mapped.z));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({
    color: entity.debugColor ?? 0x5af1c0,
    transparent: true,
    opacity: 0.95,
    depthTest: false,
  });
  const line = new THREE.LineLoop(geometry, material);
  line.renderOrder = 10000;
  return line;
}

export default class CollisionSystem {
  constructor(scene) {
    this.scene = scene;
    this.dirty = true;
    this.debugEnabled = DEBUG.enabledByDefault;
    this.collidingPairs = new Set();
  }

  invalidate() {
    this.dirty = true;
  }

  setDebug(enabled) {
    this.debugEnabled = enabled;
    for (const entity of this.scene.worldObjects.getActive()) {
      if (!entity.hitbox) continue;
      if (enabled && !entity.debugShape) {
        entity.debugShape = makeOutline(entity, this.scene.worldView);
        this.scene.worldView.scene3d.add(entity.debugShape);
      } else if (!enabled && entity.debugShape) {
        this.scene.worldView.scene3d.remove(entity.debugShape);
        entity.debugShape.geometry.dispose();
        entity.debugShape.material.dispose();
        entity.debugShape = null;
      }
    }
  }

  attachDebug(entity) {
    if (!this.debugEnabled || !entity.hitbox || entity.debugShape) return;
    entity.debugShape = makeOutline(entity, this.scene.worldView);
    this.scene.worldView.scene3d.add(entity.debugShape);
  }

  syncDebug(entity) {
    if (!entity.debugShape || !entity.hitbox) return;
    const hitbox = entity.hitbox;
    const rx = hitbox.type === "circle" ? hitbox.radius : hitbox.rx;
    const ry = hitbox.type === "circle" ? hitbox.radius : hitbox.ry;
    const points = [];
    for (let i = 0; i < 48; i += 1) {
      const angle = (i / 48) * Math.PI * 2;
      const mapped = this.scene.worldView.toWorld(entity.x + (hitbox.offsetX ?? 0) + Math.cos(angle) * rx, entity.y + (hitbox.offsetY ?? 0) + Math.sin(angle) * ry, 4);
      points.push(mapped.x, mapped.y, mapped.z);
    }
    entity.debugShape.geometry.setFromPoints(Array.from({ length: 48 }, (_, i) => new THREE.Vector3(points[i * 3], points[i * 3 + 1], points[i * 3 + 2])));
  }

  update() {
    const entities = this.scene.worldObjects.getActive().filter((entity) => entity.collisionEnabled && entity.hitbox);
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
        if (!this.collidingPairs.has(key)) {
          a.onCollision?.(b);
          b.onCollision?.(a);
        }
      }
    }

    this.collidingPairs = nextPairs;
  }
}
