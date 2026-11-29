import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const CAT_LENGTH = 1.1;
const START_YAW = 0.65;
const START_PITCH = 0.32;

/**
 * Single-model viewer on one canvas with its own render loop (the wiki has no Phaser game running).
 * Models are loaded once and cached; show() swaps the displayed one. Call dispose() to release GPU resources.
 */
export class WikiViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.loader = new GLTFLoader();
    this.cache = new Map();
    this.current = null;
    this.turntable = true;
    this.yaw = START_YAW;
    this.pitch = START_PITCH;
    this.distance = 4;
    this.target = new THREE.Vector3();
    this.elapsed = 0;
    this.clock = new THREE.Clock();
    this.cleanups = [];

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#082b3b");
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.01, 200);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.addLighting();
    this.addGround();
    this.bindInput();
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  addLighting() {
    this.scene.add(new THREE.HemisphereLight(0xc4eef0, 0x173540, 2.2));
    const key = new THREE.DirectionalLight(0xfff1dc, 3.1);
    key.position.set(-4, 7, 5);
    const rim = new THREE.DirectionalLight(0x4cc9dc, 2.4);
    rim.position.set(5, 3, -6);
    this.scene.add(key, rim);
  }

  addGround() {
    this.floor = new THREE.Mesh(
      new THREE.CircleGeometry(1, 72),
      new THREE.MeshStandardMaterial({ color: 0x947d55, roughness: 0.95, transparent: true, opacity: 0.3 }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -0.001;
    this.scene.add(this.floor);

    this.grid = new THREE.GridHelper(2, 2, 0x72dfd2, 0x2b6670);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.4;
    this.scene.add(this.grid);

    this.catGhost = new THREE.Mesh(
      new THREE.CapsuleGeometry(CAT_LENGTH * 0.2, CAT_LENGTH * 0.6, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xf0a35c, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.catGhost.rotation.z = Math.PI / 2;
    this.catGhost.visible = false;
    this.scene.add(this.catGhost);
  }

  /** Loads (or reuses) the entry's GLB and shows it. Resolves with display info, or rejects on load failure. */
  async show(entry) {
    const token = (this.showToken = Symbol(entry.id));
    const loaded = await this.load(entry);
    if (token !== this.showToken) return null; // a newer selection superseded this one

    if (this.current) this.pivot.remove(this.current.root);
    this.current = loaded;
    this.pivot.add(loaded.root);
    this.pivot.rotation.set(0, 0, 0);
    this.frameModel(loaded);
    return { size: loaded.size, triangles: loaded.triangles, clips: loaded.clips.map((clip) => clip.name) };
  }

  load(entry) {
    if (this.cache.has(entry.id)) return this.cache.get(entry.id);
    const promise = this.loader.loadAsync(entry.url).then((gltf) => this.prepare(entry, gltf));
    promise.catch(() => this.cache.delete(entry.id));
    this.cache.set(entry.id, promise);
    return promise;
  }

  prepare(entry, gltf) {
    const model = gltf.scene;
    if (entry.rotationX) model.rotation.x = entry.rotationX;
    model.updateMatrixWorld(true);
    const raw = new THREE.Box3().setFromObject(model);
    const rawSize = raw.getSize(new THREE.Vector3());
    const longest = Math.max(rawSize.x, rawSize.y, rawSize.z);
    if (!Number.isFinite(longest) || longest <= 0) throw new Error(`Érvénytelen modellméret: ${entry.name}`);

    const scale = entry.meters / longest;
    const center = raw.getCenter(new THREE.Vector3());
    const root = new THREE.Group();
    root.add(model);
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -raw.min.y * scale, -center.z * scale);
    const size = rawSize.clone().multiplyScalar(scale);
    // Floating models hover above the grid; seabed pieces and the boat rest on it.
    const lift = entry.anchor === "bottom" ? 0 : Math.max(size.y * 0.6, Math.max(size.x, size.y, size.z) * 0.2);
    root.position.y = lift;

    let triangles = 0;
    const materials = new Set();
    model.traverse((object) => {
      if (!object.isMesh) return;
      const geometry = object.geometry;
      triangles += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
      for (const material of [object.material].flat()) materials.add(material);
    });

    const mixer = gltf.animations.length ? new THREE.AnimationMixer(model) : null;
    const actions = gltf.animations.map((clip) => mixer.clipAction(clip));
    return { entry, root, size, lift, triangles: Math.round(triangles), materials: [...materials], clips: gltf.animations, mixer, actions };
  }

  frameModel(loaded) {
    const { size, lift } = loaded;
    const radius = size.length() / 2;
    this.radius = radius;
    this.target.set(0, lift + size.y / 2, 0);
    this.fitDistance = this.computeFitDistance();
    this.distance = this.fitDistance;
    this.yaw = START_YAW;
    this.pitch = START_PITCH;

    const span = radius * 3.2;
    this.floor.scale.setScalar(radius * 1.7);
    this.scene.remove(this.grid);
    this.grid.geometry.dispose();
    const step = [0.05, 0.1, 0.25, 0.5, 1, 2, 5].find((value) => span / value <= 24) ?? 10;
    const divisions = Math.ceil(span / step);
    this.grid = new THREE.GridHelper(divisions * step, divisions, 0x72dfd2, 0x2b6670);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.4;
    this.grid.visible = this.gridVisible ?? true;
    this.scene.add(this.grid);
    this.gridStep = step;

    this.catGhost.position.set(-(size.x / 2 + CAT_LENGTH / 2 + CAT_LENGTH * 0.1), CAT_LENGTH * 0.2, size.z / 2);
    this.scene.fog = new THREE.Fog("#082b3b", radius * 6, radius * 18);
    this.placeCamera();
    this.playClip(loaded.clips[0]?.name);
  }

  clips() {
    return this.current?.clips.map((clip) => clip.name) ?? [];
  }

  playClip(name) {
    const loaded = this.current;
    if (!loaded?.mixer) return;
    loaded.actions.forEach((action) => action.stop());
    const action = loaded.actions[loaded.clips.findIndex((clip) => clip.name === name)] ?? loaded.actions[0];
    if (!action) return;
    action.reset().play();
    action.paused = this.paused ?? false;
  }

  setPaused(paused) {
    this.paused = paused;
    this.current?.actions.forEach((action) => (action.paused = paused));
  }

  setTurntable(on) {
    this.turntable = on;
  }

  setGrid(on) {
    this.gridVisible = on;
    this.grid.visible = on;
  }

  setCatScale(on) {
    this.catGhost.visible = on;
  }

  setWireframe(on) {
    this.current?.materials.forEach((material) => (material.wireframe = on));
    this.wireframe = on;
  }

  resetView() {
    if (!this.current) return;
    this.yaw = START_YAW;
    this.pitch = START_PITCH;
    this.distance = this.fitDistance;
    this.pivot.rotation.y = 0;
    this.placeCamera();
  }

  placeCamera() {
    const horizontal = this.distance * Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * horizontal,
      this.target.y + this.distance * Math.sin(this.pitch),
      this.target.z + Math.cos(this.yaw) * horizontal,
    );
    this.camera.near = Math.max(this.distance / 200, 0.005);
    this.camera.far = this.distance * 40;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.target);
  }

  bindInput() {
    let drag = null;
    const onDown = (event) => {
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    };
    const onMove = (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      this.yaw -= (event.clientX - drag.x) * 0.006;
      this.pitch = THREE.MathUtils.clamp(this.pitch + (event.clientY - drag.y) * 0.004, -0.1, 1.35);
      drag.x = event.clientX;
      drag.y = event.clientY;
      this.placeCamera();
    };
    const onUp = (event) => {
      if (drag?.id === event.pointerId) drag = null;
    };
    const onWheel = (event) => {
      event.preventDefault();
      if (!this.fitDistance) return;
      this.distance = THREE.MathUtils.clamp(this.distance * Math.exp(event.deltaY * 0.0012), this.fitDistance * 0.35, this.fitDistance * 3.5);
      this.placeCamera();
    };
    const onResize = () => this.resize();
    this.canvas.addEventListener("pointerdown", onDown);
    this.canvas.addEventListener("pointermove", onMove);
    this.canvas.addEventListener("pointerup", onUp);
    this.canvas.addEventListener("pointercancel", onUp);
    this.canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onResize);
    this.cleanups.push(
      () => this.canvas.removeEventListener("pointerdown", onDown),
      () => this.canvas.removeEventListener("pointermove", onMove),
      () => this.canvas.removeEventListener("pointerup", onUp),
      () => this.canvas.removeEventListener("pointercancel", onUp),
      () => this.canvas.removeEventListener("wheel", onWheel),
      () => window.removeEventListener("resize", onResize),
    );
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.renderer.setSize(width, height, false);
    if (this.radius) {
      const keep = this.distance / this.fitDistance;
      this.fitDistance = this.computeFitDistance();
      this.distance = this.fitDistance * keep;
      this.placeCamera();
    } else {
      this.camera.updateProjectionMatrix();
    }
  }

  computeFitDistance() {
    const vertical = THREE.MathUtils.degToRad(this.camera.fov);
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * this.camera.aspect);
    return (this.radius * 1.4) / Math.sin(Math.min(vertical, horizontal) / 2);
  }

  frame() {
    const delta = Math.min(this.clock.getDelta(), 0.1);
    this.elapsed += delta;
    const loaded = this.current;
    if (loaded?.mixer && !this.paused) loaded.mixer.update(delta);
    if (this.turntable) this.pivot.rotation.y += delta * 0.35;
    if (loaded && loaded.entry.anchor !== "bottom") {
      loaded.root.position.y = loaded.lift + Math.sin(this.elapsed * 1.3) * this.radius * 0.03;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.cleanups.splice(0).forEach((cleanup) => cleanup());
    this.scene.traverse((object) => {
      object.geometry?.dispose();
      for (const material of [object.material].flat()) {
        if (!material) continue;
        for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
        material.dispose();
      }
    });
    this.renderer.dispose();
  }
}
