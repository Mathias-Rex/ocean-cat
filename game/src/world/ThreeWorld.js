import * as THREE from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { VIEW, WORLD } from "../config/tuning.js";

const MODEL_TO_WORLD_SCALE = 20;

export default class ThreeWorld {
  constructor(canvas, models) {
    this.models = models;
    this.scene3d = new THREE.Scene();
    this.scene3d.background = new THREE.Color(0x063d59);
    this.camera = new THREE.OrthographicCamera(-VIEW.width / 2, VIEW.width / 2, VIEW.height / 2, -VIEW.height / 2, 0.1, 3000);
    this.camera.position.set(0, 0, 1200);
    this.camera.lookAt(0, 0, 0);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setSize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene3d.add(new THREE.HemisphereLight(0xc9f6ff, 0x062b46, 2.1));
    const light = new THREE.DirectionalLight(0xffffff, 2.4);
    light.position.set(-300, 500, 700);
    this.scene3d.add(light);
    this.root = new THREE.Group();
    this.scene3d.add(this.root);
    this.entities = new Map();
    this.mixers = new Map();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    this.canvas = canvas;
    this.resize();
    this.addEnvironment();
  }

  toWorld(x, y, z = 0) { return { x: x - WORLD.columns * VIEW.width / 2, y: WORLD.rows * VIEW.height / 2 - y, z }; }

  resize() {
    if (!this.canvas) return;
    const width = this.canvas.clientWidth || innerWidth;
    const height = this.canvas.clientHeight || innerHeight;
    const aspect = width / height;
    const viewAspect = VIEW.width / VIEW.height;
    const halfH = VIEW.height / 2;
    const halfW = halfH * Math.max(viewAspect, aspect);
    this.camera.left = -halfW; this.camera.right = halfW;
    this.camera.top = halfH; this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  addEnvironment() {
    this.environmentRoot = new THREE.Group();
    this.root.add(this.environmentRoot);
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.columns * VIEW.width, WORLD.rows * VIEW.height), new THREE.MeshBasicMaterial({ color: 0x08739a }));
    ocean.userData.generatedGeometry = true;
    const p = this.toWorld(WORLD.columns * VIEW.width / 2, WORLD.rows * VIEW.height / 2, -15);
    ocean.position.set(p.x, p.y, p.z); this.environmentRoot.add(ocean);
    const surfaceY = WORLD.rows * VIEW.height / 2 - WORLD.surfaceY;
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.columns * VIEW.width, 20), new THREE.MeshBasicMaterial({ color: 0x73e1d7 }));
    surface.userData.generatedGeometry = true; surface.position.set(0, surfaceY, -5); this.environmentRoot.add(surface);
    const seabed = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.columns * VIEW.width, 90), new THREE.MeshBasicMaterial({ color: 0x927b58 }));
    seabed.userData.generatedGeometry = true; seabed.position.set(0, WORLD.rows * VIEW.height / 2 - WORLD.seabedY - 45, -4); this.environmentRoot.add(seabed);
    const bands = new THREE.Group();
    for (let i = 1; i < 10; i += 1) {
      const y = WORLD.rows * VIEW.height / 2 - i * 125;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.columns * VIEW.width, 2), new THREE.MeshBasicMaterial({ color: 0x49b9c7, transparent: true, opacity: 0.08 }));
      line.userData.generatedGeometry = true;
      line.position.set(0, y, -3); bands.add(line);
    }
    this.environmentRoot.add(bands);
  }

  attachEnvironment(entity) {
    entity.visual = this.environmentRoot;
    this.entities.set(entity.id, this.environmentRoot);
  }

  makeModel(key, { scale = 1, skinned = false } = {}) {
    const source = this.models[key]?.scene;
    if (!source) return null;
    const object = skinned ? cloneSkinned(source) : source.clone(true);
    object.scale.multiplyScalar(MODEL_TO_WORLD_SCALE * scale);
    object.traverse((child) => { if (child.isMesh) { child.castShadow = false; child.receiveShadow = false; child.material = Array.isArray(child.material) ? child.material.map((material) => material.clone()) : child.material.clone(); } });
    return object;
  }

  attachEntity(entity, object, animation = null) {
    if (!object) return;
    this.entities.set(entity.id, object); entity.visual = object; this.root.add(object);
    const pos = this.toWorld(entity.x, entity.y, entity.renderZ ?? 0); object.position.set(pos.x, pos.y, pos.z);
    if (animation && this.models[animation]?.animations?.length) {
      const mixer = new THREE.AnimationMixer(object);
      mixer.clipAction(this.models[animation].animations[0]).play();
      this.mixers.set(entity.id, mixer);
    }
  }

  attachBox(entity, size, color) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: 0.72 }));
    mesh.userData.generatedGeometry = true;
    this.attachEntity(entity, mesh);
  }

  detachEntity(entity) {
    const object = this.entities.get(entity.id);
    if (!object) return;
    this.root.remove(object); this.entities.delete(entity.id);
    const mixer = this.mixers.get(entity.id); mixer?.stopAllAction(); this.mixers.delete(entity.id);
    object.traverse((child) => { if (child.userData.generatedGeometry) child.geometry?.dispose(); if (child.material) for (const m of (Array.isArray(child.material) ? child.material : [child.material])) m.dispose(); });
  }

  update(deltaSeconds, cameraX, cameraY) {
    this.camera.position.x = cameraX - WORLD.columns * VIEW.width / 2;
    this.camera.position.y = WORLD.rows * VIEW.height / 2 - cameraY;
    this.mixers.forEach((mixer) => mixer.update(deltaSeconds));
    this.renderer.render(this.scene3d, this.camera);
  }

  destroy() {
    this.resizeObserver?.disconnect();
    for (const object of this.entities.values()) this.root.remove(object);
    this.environmentRoot.traverse((child) => {
      if (child.userData.generatedGeometry) child.geometry?.dispose();
      if (child.material) for (const material of (Array.isArray(child.material) ? child.material : [child.material])) material.dispose();
    });
    this.entities.clear(); this.mixers.clear(); this.renderer.dispose();
  }
}
