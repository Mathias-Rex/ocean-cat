import Phaser from "phaser";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { ASSET, CAT_LENGTH } from "../asset.js";

// Phaser (headless) owns the update loop; Three.js owns the single visible canvas
// and renders once per Phaser update. Everything is disposed on scene shutdown.

const NICE_STEPS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5];

export default class AssetStudyScene extends Phaser.Scene {
  constructor() {
    super("AssetStudyScene");
    this.elapsed = 0;
    this.isPlaying = true;
    this.playbackSpeed = 1;
    this.turntable = true;
    this.cameraYaw = 0.65;
    this.cameraPitch = 0.32;
    this.cleanupCallbacks = [];
  }

  create() {
    this.disposed = false;
    this.canvas = document.getElementById("three-canvas");
    this.status = document.getElementById("asset-status");

    this.scene3d = new THREE.Scene();
    this.scene3d.background = new THREE.Color("#082d3b");
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.01, 200);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));

    this.pivot = new THREE.Group();
    this.scene3d.add(this.pivot);
    this.helpers = new THREE.Group();
    this.scene3d.add(this.helpers);

    this.addLighting();
    this.bindControls();
    this.resize();
    this.loadModel();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.dispose, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.dispose, this);
  }

  addLighting() {
    this.scene3d.add(new THREE.HemisphereLight(0xc4eef0, 0x173540, 2.2));
    const key = new THREE.DirectionalLight(0xfff1dc, 3.1);
    key.position.set(-4, 7, 5);
    this.scene3d.add(key);
    const rim = new THREE.DirectionalLight(0x4cc9dc, 2.4);
    rim.position.set(5, 3, -6);
    this.scene3d.add(rim);
    const fill = new THREE.DirectionalLight(0xffc98a, 0.9);
    fill.position.set(3, 1, 4);
    this.scene3d.add(fill);
  }

  loadModel() {
    this.status.textContent = "MODELL BETÖLTÉSE…";
    new GLTFLoader().load(
      ASSET.url,
      (gltf) => this.onModelLoaded(gltf),
      undefined,
      (error) => this.showError(error),
    );
  }

  onModelLoaded(gltf) {
    const model = gltf.scene;
    const rawBounds = new THREE.Box3().setFromObject(model);
    const rawSize = rawBounds.getSize(new THREE.Vector3());
    const longest = Math.max(rawSize.x, rawSize.y, rawSize.z);
    if (!Number.isFinite(longest) || longest <= 0) {
      this.showError(new Error("A modell befoglaló mérete nem érvényes."));
      return;
    }

    // Normalise to the game-scale size so 1 world unit = 1 meter.
    const scale = ASSET.meters / longest;
    const center = rawBounds.getCenter(new THREE.Vector3());
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -rawBounds.min.y * scale, -center.z * scale);

    this.model = model;
    this.size = rawSize.clone().multiplyScalar(scale);
    this.radius = this.size.length() / 2;
    this.floatHeight = ASSET.anchor === "center" ? Math.max(this.size.y * 0.6, this.radius * 0.35) : 0;
    this.pivot.position.y = this.floatHeight;
    this.pivot.add(model);

    this.collectStats(model);
    this.buildEnvironment();
    this.buildHelpers();
    this.buildParts(model);
    this.setupAnimation(model, gltf.animations);

    this.cameraTarget = new THREE.Vector3(0, this.floatHeight + this.size.y / 2, 0);
    this.cameraDistance = this.fitDistance();
    this.minDistance = this.cameraDistance * 0.35;
    this.maxDistance = this.cameraDistance * 3.5;
    this.positionCamera();
    this.renderStats();
    if (!this.mixer) this.status.textContent = `BETÖLTVE · ${ASSET.meters} M`;
  }

  fitDistance() {
    const verticalFov = THREE.MathUtils.degToRad(this.camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * this.camera.aspect);
    const fov = Math.min(verticalFov, horizontalFov);
    return (this.radius * 1.35) / Math.sin(fov / 2);
  }

  collectStats(model) {
    const materials = new Map();
    let triangles = 0;
    let meshes = 0;
    model.traverse((object) => {
      if (!object.isMesh) return;
      meshes += 1;
      const geometry = object.geometry;
      triangles += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material && !materials.has(material.name)) materials.set(material.name, material);
      }
    });
    this.stats = { triangles: Math.round(triangles), meshes, materials: [...materials.values()] };
  }

  buildEnvironment() {
    const extent = Math.max(this.radius * 14, 6);
    this.scene3d.fog = new THREE.Fog("#082d3b", this.radius * 5, extent);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(extent, 96),
      new THREE.MeshStandardMaterial({ color: 0x123e4b, roughness: 0.85, metalness: 0.02 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    this.scene3d.add(floor);

    const sand = new THREE.Mesh(
      new THREE.CircleGeometry(this.radius * 1.6, 72),
      new THREE.MeshStandardMaterial({ color: 0x947d55, roughness: 0.95, transparent: true, opacity: 0.32 }),
    );
    sand.rotation.x = -Math.PI / 2;
    sand.position.y = -0.001;
    this.scene3d.add(sand);

    const bubbleMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x74d9df,
      roughness: 0.12,
      transmission: 0.7,
      transparent: true,
      opacity: 0.45,
    });
    const bubbleGeometry = new THREE.SphereGeometry(this.radius * 0.025, 14, 9);
    this.bubbleHeight = this.radius * 3;
    this.bubbles = [];
    for (let index = 0; index < 16; index += 1) {
      const bubble = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
      const ring = this.radius * (1.1 + (index % 3) * 0.25);
      bubble.position.set(Math.sin(index * 7.3) * ring, 0, Math.cos(index * 4.7) * ring);
      bubble.scale.setScalar(0.55 + ((index * 11) % 7) / 10);
      bubble.userData.baseX = bubble.position.x;
      bubble.userData.phase = index * 0.92;
      this.scene3d.add(bubble);
      this.bubbles.push(bubble);
    }
  }

  buildHelpers() {
    const span = Math.max(this.size.x, this.size.z, CAT_LENGTH) * 2.4;
    const step = NICE_STEPS.find((value) => span / value <= 24) ?? 10;
    const divisions = Math.ceil(span / step);
    this.grid = new THREE.GridHelper(divisions * step, divisions, 0x72dfd2, 0x2b6670);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.45;
    this.grid.position.y = 0.001;
    this.helpers.add(this.grid);
    this.gridStep = step;

    const box = new THREE.Box3(
      new THREE.Vector3(-this.size.x / 2, this.floatHeight, -this.size.z / 2),
      new THREE.Vector3(this.size.x / 2, this.floatHeight + this.size.y, this.size.z / 2),
    );
    this.boundsHelper = new THREE.Box3Helper(box, 0xffc77d);
    this.boundsHelper.visible = false;
    this.helpers.add(this.boundsHelper);

    // Ghost capsule matching the cat's game-scale length, for size comparison.
    const catRadius = CAT_LENGTH * 0.2;
    const catGhost = new THREE.Mesh(
      new THREE.CapsuleGeometry(catRadius, CAT_LENGTH - catRadius * 2, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xf0a35c, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    catGhost.rotation.z = Math.PI / 2;
    catGhost.position.set(-(this.size.x / 2 + CAT_LENGTH / 2 + 0.1 * CAT_LENGTH), catRadius, this.size.z / 2);
    catGhost.visible = false;
    this.catGhost = catGhost;
    this.helpers.add(catGhost);
  }

  buildParts(model) {
    const list = document.getElementById("part-list");
    const section = document.getElementById("parts-section");
    const parts = model.children.filter((child) => child.name);
    if (parts.length < 2 || parts.length > 8) return;
    section.hidden = false;
    for (const part of parts) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip is-on";
      button.textContent = part.name;
      button.setAttribute("aria-pressed", "true");
      const toggle = () => {
        part.visible = !part.visible;
        button.classList.toggle("is-on", part.visible);
        button.setAttribute("aria-pressed", String(part.visible));
      };
      button.addEventListener("click", toggle);
      this.cleanupCallbacks.push(() => button.removeEventListener("click", toggle));
      list.append(button);
    }
  }

  setupAnimation(model, clips) {
    if (clips.length === 0) return;
    document.getElementById("animation-deck").hidden = false;
    const select = document.getElementById("clip-select");
    for (const clip of clips) select.append(new Option(clip.name, clip.name));
    this.mixer = new THREE.AnimationMixer(model);
    this.clips = clips;

    const playClip = () => {
      const clip = clips.find((candidate) => candidate.name === select.value) ?? clips[0];
      this.action?.stop();
      this.action = this.mixer.clipAction(clip);
      this.action.setLoop(THREE.LoopRepeat, Infinity);
      this.action.timeScale = this.playbackSpeed;
      this.action.paused = !this.isPlaying;
      this.action.play();
      this.status.textContent = `ANIMÁCIÓ · ${clip.name} · ${clip.duration.toFixed(1)} S`;
    };
    select.addEventListener("change", playClip);
    this.cleanupCallbacks.push(() => select.removeEventListener("change", playClip));
    playClip();
  }

  renderStats() {
    const format = (value) => (value < 1 ? `${(value * 100).toFixed(1)} cm` : `${value.toFixed(2)} m`);
    document.getElementById("dim-x").textContent = format(this.size.x);
    document.getElementById("dim-y").textContent = format(this.size.y);
    document.getElementById("dim-z").textContent = format(this.size.z);
    document.getElementById("stat-cat").textContent = `${(ASSET.meters / CAT_LENGTH).toFixed(2)}×`;
    document.getElementById("stat-tris").textContent = this.stats.triangles.toLocaleString("hu-HU");
    document.getElementById("stat-meshes").textContent = String(this.stats.meshes);
    document.getElementById("stat-grid").textContent = format(this.gridStep);

    const list = document.getElementById("material-list");
    list.replaceChildren();
    for (const material of this.stats.materials) {
      const item = document.createElement("li");
      const swatch = document.createElement("span");
      swatch.className = "swatch";
      if (material.color) swatch.style.background = `#${material.color.getHexString(THREE.SRGBColorSpace)}`;
      item.append(swatch, document.createTextNode(material.name || "(névtelen)"));
      list.append(item);
    }
    document.getElementById("material-count").textContent = String(this.stats.materials.length);
  }

  bindControls() {
    const toggles = {
      "toggle-turntable": (on) => (this.turntable = on),
      "toggle-grid": (on) => this.grid && (this.grid.visible = on),
      "toggle-bounds": (on) => this.boundsHelper && (this.boundsHelper.visible = on),
      "toggle-cat": (on) => this.catGhost && (this.catGhost.visible = on),
      "toggle-wireframe": (on) =>
        this.stats?.materials.forEach((material) => {
          material.wireframe = on;
        }),
    };
    for (const [id, apply] of Object.entries(toggles)) {
      const button = document.getElementById(id);
      const onClick = () => {
        const on = !button.classList.contains("is-on");
        button.classList.toggle("is-on", on);
        button.setAttribute("aria-pressed", String(on));
        apply(on);
      };
      button.addEventListener("click", onClick);
      this.cleanupCallbacks.push(() => button.removeEventListener("click", onClick));
    }

    const resetButton = document.getElementById("reset-camera");
    const onReset = () => {
      this.cameraYaw = 0.65;
      this.cameraPitch = 0.32;
      if (this.radius) this.cameraDistance = this.fitDistance();
      this.pivot.rotation.y = 0;
      this.positionCamera();
    };
    resetButton.addEventListener("click", onReset);

    const playButton = document.getElementById("toggle-play");
    const togglePlayback = () => {
      this.isPlaying = !this.isPlaying;
      if (this.action) this.action.paused = !this.isPlaying;
      playButton.classList.toggle("is-playing", this.isPlaying);
      playButton.setAttribute("aria-label", this.isPlaying ? "Animáció szüneteltetése" : "Animáció folytatása");
    };
    playButton.addEventListener("click", togglePlayback);

    const speedInput = document.getElementById("speed");
    const speedValue = document.getElementById("speed-value");
    const changeSpeed = () => {
      this.playbackSpeed = Number(speedInput.value);
      speedValue.value = `${this.playbackSpeed.toFixed(1)}×`;
      if (this.action) this.action.timeScale = this.playbackSpeed;
    };
    speedInput.addEventListener("input", changeSpeed);

    const onPointerDown = (event) => {
      this.dragPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event) => {
      if (!this.dragPointer || this.dragPointer.id !== event.pointerId) return;
      this.cameraYaw -= (event.clientX - this.dragPointer.x) * 0.006;
      this.cameraPitch = THREE.MathUtils.clamp(
        this.cameraPitch + (event.clientY - this.dragPointer.y) * 0.004,
        -0.1,
        1.35,
      );
      this.dragPointer.x = event.clientX;
      this.dragPointer.y = event.clientY;
      this.positionCamera();
    };
    const onPointerUp = (event) => {
      if (this.dragPointer?.id === event.pointerId) this.dragPointer = null;
    };
    const onWheel = (event) => {
      event.preventDefault();
      if (!this.cameraDistance) return;
      this.cameraDistance = THREE.MathUtils.clamp(
        this.cameraDistance * Math.exp(event.deltaY * 0.0012),
        this.minDistance,
        this.maxDistance,
      );
      this.positionCamera();
    };
    const onKeyDown = (event) => {
      if (event.code !== "Space" || event.repeat) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      event.preventDefault();
      if (this.mixer) togglePlayback();
      else document.getElementById("toggle-turntable").click();
    };
    const onResize = () => this.resize();

    this.canvas.addEventListener("pointerdown", onPointerDown);
    this.canvas.addEventListener("pointermove", onPointerMove);
    this.canvas.addEventListener("pointerup", onPointerUp);
    this.canvas.addEventListener("pointercancel", onPointerUp);
    this.canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);

    this.cleanupCallbacks.push(
      () => resetButton.removeEventListener("click", onReset),
      () => playButton.removeEventListener("click", togglePlayback),
      () => speedInput.removeEventListener("input", changeSpeed),
      () => this.canvas.removeEventListener("pointerdown", onPointerDown),
      () => this.canvas.removeEventListener("pointermove", onPointerMove),
      () => this.canvas.removeEventListener("pointerup", onPointerUp),
      () => this.canvas.removeEventListener("pointercancel", onPointerUp),
      () => this.canvas.removeEventListener("wheel", onWheel),
      () => window.removeEventListener("keydown", onKeyDown),
      () => window.removeEventListener("resize", onResize),
    );
  }

  positionCamera() {
    if (!this.cameraTarget) return;
    const horizontal = this.cameraDistance * Math.cos(this.cameraPitch);
    this.camera.position.set(
      this.cameraTarget.x + Math.sin(this.cameraYaw) * horizontal,
      this.cameraTarget.y + this.cameraDistance * Math.sin(this.cameraPitch),
      this.cameraTarget.z + Math.cos(this.cameraYaw) * horizontal,
    );
    this.camera.near = Math.max(this.cameraDistance / 200, 0.005);
    this.camera.far = this.cameraDistance * 40;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.cameraTarget);
  }

  resize() {
    if (!this.canvas || !this.renderer) return;
    const bounds = this.canvas.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0) return;
    this.camera.aspect = bounds.width / bounds.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(bounds.width, bounds.height, false);
    this.positionCamera();
  }

  showError(error) {
    console.error(`Nem sikerült betölteni: ${ASSET.file}`, error);
    this.status.textContent = `HIBA: ${error.message}`;
  }

  update(_time, delta) {
    if (!this.renderer) return;
    const seconds = delta / 1000;
    this.elapsed += seconds;
    if (this.mixer && this.isPlaying) this.mixer.update(seconds * this.playbackSpeed);
    if (this.turntable) this.pivot.rotation.y += seconds * 0.35;
    if (this.model && ASSET.anchor === "center") {
      this.pivot.position.y = this.floatHeight + Math.sin(this.elapsed * 1.3) * this.radius * 0.04;
    }
    if (this.bubbles) {
      for (const bubble of this.bubbles) {
        const t = (this.elapsed * 0.12 + bubble.userData.phase * 0.25) % 1;
        bubble.position.y = t * this.bubbleHeight;
        bubble.position.x = bubble.userData.baseX + Math.sin(this.elapsed * 0.64 + bubble.userData.phase) * this.radius * 0.03;
      }
    }
    this.renderer.render(this.scene3d, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const cleanup of this.cleanupCallbacks.splice(0)) cleanup();
    this.mixer?.stopAllAction();
    this.scene3d?.traverse((object) => {
      object.geometry?.dispose();
      for (const material of [object.material].flat()) {
        if (!material) continue;
        for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
        material.dispose();
      }
    });
    this.renderer?.dispose();
    this.renderer = null;
  }
}
