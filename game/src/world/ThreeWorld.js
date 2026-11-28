import * as THREE from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ENVIRONMENT as ENV, MODEL_SPECS, PIXELS_PER_METER, VIEW, WORLD } from "../config/tuning.js";
import OceanEnvironment from "./OceanEnvironment.js";

const HEMISPHERE_INTENSITY = 2.1;
const SUN_INTENSITY = 2.4;

function measure(size, axis) {
  return axis === "longest" ? Math.max(size.x, size.y, size.z) : size[axis];
}

/**
 * Static models arrive as hundreds of small meshes (the ship alone has ~500). Merging them per material
 * keeps the draw-call count low; animated or skinned models keep their node hierarchy.
 */
function mergeStaticModel(source) {
  source.updateMatrixWorld(true);
  const groups = new Map();
  source.traverse((child) => {
    if (!child.isMesh || Array.isArray(child.material)) return;
    let geometry = child.geometry.clone().applyMatrix4(child.matrixWorld);
    if (geometry.index) geometry = geometry.toNonIndexed();
    const signature = Object.keys(geometry.attributes).sort().join(",");
    const key = `${child.material.uuid}|${signature}`;
    if (!groups.has(key)) groups.set(key, { material: child.material, geometries: [] });
    groups.get(key).geometries.push(geometry);
  });
  const merged = new THREE.Group();
  merged.name = `${source.name || "model"}-merged`;
  for (const { material, geometries } of groups.values()) {
    const geometry = mergeGeometries(geometries, false);
    for (const part of geometries) part.dispose();
    if (geometry) merged.add(new THREE.Mesh(geometry, material));
  }
  return merged;
}

function disposeMaterials(object) {
  object.traverse((child) => {
    if (child.userData.generatedGeometry) child.geometry?.dispose();
    if (!child.material) return;
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) material.dispose();
  });
}

/**
 * Owns the single Three.js renderer, the camera and all visuals. Gameplay coordinates are game-plane
 * pixels (y down); `toWorld` maps them to Three.js units (y up) on the z = 0 play plane.
 *
 * A narrow-angle perspective camera shows the play plane at exactly VIEW.height pixels tall, while
 * scenery behind it (seabed, water surface) recedes with depth and fades into the water through fog.
 */
export default class ThreeWorld {
  constructor(canvas, models, shadeElement = null) {
    this.canvas = canvas;
    this.models = models;
    this.shadeElement = shadeElement;
    this.normalizations = new Map();
    this.sources = new Map();
    this.entities = new Map();
    this.mixers = new Map();
    this.flashes = new Map();
    this.elapsed = 0;

    this.shallowColor = new THREE.Color(ENV.shallowWater);
    this.deepColor = new THREE.Color(ENV.deepWater);
    this.waterColor = this.shallowColor.clone();
    this.scene3d = new THREE.Scene();
    this.scene3d.background = this.waterColor;
    this.scene3d.fog = new THREE.Fog(this.waterColor, ENV.cameraDistance, ENV.cameraDistance + ENV.fogFarShallow);

    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(VIEW.height / 2 / ENV.cameraDistance));
    this.camera = new THREE.PerspectiveCamera(
      fov,
      VIEW.width / VIEW.height,
      10,
      ENV.cameraDistance + ENV.skyDistance + 1000,
    );
    this.camera.position.set(0, 0, ENV.cameraDistance);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.hemisphere = new THREE.HemisphereLight(0xc9f6ff, 0x062b46, HEMISPHERE_INTENSITY);
    this.sun = new THREE.DirectionalLight(0xffffff, SUN_INTENSITY);
    this.sun.position.set(-300, 500, 700);
    this.scene3d.add(this.hemisphere, this.sun);

    this.root = new THREE.Group();
    this.scene3d.add(this.root);
    this.environment = new OceanEnvironment(this.scene3d, (x, y, z) => this.toWorld(x, y, z));

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    this.resize();
  }

  toWorld(x, y, z = 0) {
    return { x: x - WORLD.width / 2, y: WORLD.height / 2 - y, z };
  }

  get visibleWidth() {
    return VIEW.height * this.camera.aspect;
  }

  resize() {
    if (!this.canvas) return;
    const width = this.canvas.clientWidth || innerWidth;
    const height = this.canvas.clientHeight || innerHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  // Scale and centre are measured once per model so every copy shares the all-assets study size.
  normalization(key, oriented) {
    if (this.normalizations.has(key)) return this.normalizations.get(key);
    const spec = MODEL_SPECS[key];
    oriented.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(oriented);
    const size = bounds.getSize(new THREE.Vector3());
    const measured = measure(size, spec.axis ?? "longest");
    const scale = measured > 0 ? (spec.meters * PIXELS_PER_METER) / measured : 1;
    const center = bounds.getCenter(new THREE.Vector3());
    const anchorY = spec.anchor === "bottom" ? bounds.min.y : center.y;
    const result = { scale, offset: new THREE.Vector3(-center.x, -anchorY, -center.z).multiplyScalar(scale) };
    this.normalizations.set(key, result);
    return result;
  }

  /**
   * Returns a pivot group for a loaded model, or null when the model failed to load. Inside the pivot the
   * model is scaled to its MODEL_SPECS size, centred (or bottom-anchored) and turned to face +X with +Y up.
   */
  modelSource(key, spec) {
    if (this.sources.has(key)) return this.sources.get(key);
    const scene = this.models[key]?.scene ?? null;
    const source = scene && !spec.skinned && !spec.animation ? mergeStaticModel(scene) : scene;
    this.sources.set(key, source);
    return source;
  }

  makeModel(key, { scale = 1 } = {}) {
    const spec = MODEL_SPECS[key];
    const source = spec ? this.modelSource(key, spec) : null;
    if (!source) return null;
    const model = spec.skinned ? cloneSkinned(source) : source.clone(true);
    model.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = false;
      child.receiveShadow = false;
      child.material = Array.isArray(child.material)
        ? child.material.map((material) => material.clone())
        : child.material.clone();
    });
    const oriented = new THREE.Group();
    oriented.add(model);
    if (spec.forward === "z") oriented.rotation.y = Math.PI / 2;
    if (spec.rotationX) oriented.rotation.x = spec.rotationX;
    const { scale: baseScale, offset } = this.normalization(key, oriented);
    oriented.scale.setScalar(baseScale * scale);
    oriented.position.copy(offset).multiplyScalar(scale);
    const pivot = new THREE.Group();
    pivot.name = `${key}-pivot`;
    pivot.add(oriented);
    pivot.userData.model = model;
    pivot.userData.modelKey = key;
    return pivot;
  }

  attachEntity(entity, object) {
    if (!object) return;
    this.entities.set(entity.id, object);
    entity.visual = object;
    this.root.add(object);
    const pos = this.toWorld(entity.x, entity.y, entity.renderZ ?? 0);
    object.position.set(pos.x, pos.y, pos.z);
    const key = object.userData.modelKey;
    const clip = key && MODEL_SPECS[key]?.animation ? this.models[key]?.animations?.[0] : null;
    if (clip) {
      const mixer = new THREE.AnimationMixer(object.userData.model);
      mixer.clipAction(clip).play();
      this.mixers.set(entity.id, mixer);
    }
  }

  attachBox(entity, size, color) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(...size),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72 }),
    );
    mesh.userData.generatedGeometry = true;
    this.attachEntity(entity, mesh);
  }

  attachModelOrBox(entity, key, fallbackSize, fallbackColor, options) {
    const model = this.makeModel(key, options);
    if (model) this.attachEntity(entity, model);
    else this.attachBox(entity, fallbackSize, fallbackColor);
  }

  /** Plays an entity's looping clip faster or slower (1 = normal), e.g. the shark's jaw during a bite. */
  setAnimationSpeed(entity, speed) {
    const mixer = this.mixers.get(entity.id);
    if (mixer) mixer.timeScale = speed;
  }

  /** Tints an entity's materials toward `color` and fades back over `durationMs` (hurt feedback). */
  flash(entity, color, durationMs) {
    const object = this.entities.get(entity.id);
    if (!object) return;
    const materials = [];
    object.traverse((child) => {
      for (const material of Array.isArray(child.material) ? child.material : child.material ? [child.material] : []) {
        if (material.emissive) materials.push({ material, original: material.emissive.clone() });
      }
    });
    const previous = this.flashes.get(entity.id);
    if (previous) for (const entry of previous.materials) entry.material.emissive.copy(entry.original);
    this.flashes.set(entity.id, {
      materials,
      color: new THREE.Color(color),
      remaining: durationMs,
      duration: durationMs,
    });
  }

  updateFlashes(deltaMs) {
    for (const [id, flash] of this.flashes) {
      flash.remaining = Math.max(0, flash.remaining - deltaMs);
      const strength = flash.remaining / flash.duration;
      for (const entry of flash.materials) entry.material.emissive.copy(entry.original).lerp(flash.color, strength);
      if (flash.remaining <= 0) this.flashes.delete(id);
    }
  }

  detachEntity(entity) {
    this.flashes.delete(entity.id);
    const object = this.entities.get(entity.id);
    if (!object) return;
    object.removeFromParent();
    this.entities.delete(entity.id);
    this.mixers.get(entity.id)?.stopAllAction();
    this.mixers.delete(entity.id);
    disposeMaterials(object);
  }

  /** Water darkens and visibility drops with the diver's depth (0 = surface, 1 = seabed). */
  applyDepth(depth, focusX, focusY) {
    this.waterColor.copy(this.shallowColor).lerp(this.deepColor, depth);
    this.scene3d.fog.color.copy(this.waterColor);
    this.scene3d.fog.far = this.scene3d.fog.near + THREE.MathUtils.lerp(ENV.fogFarShallow, ENV.fogFarDeep, depth);
    const light = 1 - ENV.lightDimming * depth;
    this.hemisphere.intensity = HEMISPHERE_INTENSITY * light;
    this.sun.intensity = SUN_INTENSITY * light;
    if (!this.shadeElement) return;
    const style = this.shadeElement.style;
    style.opacity = String(depth * ENV.shadeMaxOpacity);
    style.setProperty("--focus-x", `${50 + ((focusX - this.camera.userData.gameX) / this.visibleWidth) * 100}%`);
    style.setProperty("--focus-y", `${50 + ((focusY - this.camera.userData.gameY) / VIEW.height) * 100}%`);
    style.setProperty("--clear-radius", `${THREE.MathUtils.lerp(70, 26, depth)}%`);
  }

  update(deltaSeconds, { cameraX, cameraY, focusX = cameraX, focusY = cameraY, depth = 0 }) {
    this.elapsed += deltaSeconds;
    const cameraWorld = this.toWorld(cameraX, cameraY);
    this.camera.position.x = cameraWorld.x;
    this.camera.position.y = cameraWorld.y;
    this.camera.userData.gameX = cameraX;
    this.camera.userData.gameY = cameraY;
    this.applyDepth(depth, focusX, focusY);
    this.environment.update(this.elapsed, this.camera);
    this.mixers.forEach((mixer) => mixer.update(deltaSeconds));
    this.updateFlashes(deltaSeconds * 1000);
    this.renderer.render(this.scene3d, this.camera);
  }

  destroy() {
    this.resizeObserver?.disconnect();
    for (const object of this.entities.values()) {
      object.removeFromParent();
      disposeMaterials(object);
    }
    this.environment.destroy();
    // Merged sources own their geometry; original glTF scenes are shared across runs and stay intact.
    for (const [key, source] of this.sources) {
      if (source && source !== this.models[key]?.scene) source.traverse((child) => child.geometry?.dispose());
    }
    this.sources.clear();
    this.entities.clear();
    this.mixers.clear();
    if (this.shadeElement) this.shadeElement.style.opacity = "0";
    this.renderer.dispose();
  }
}
