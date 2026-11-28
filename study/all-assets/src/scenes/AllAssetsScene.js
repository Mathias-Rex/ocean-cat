import Phaser from "phaser";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { ASSETS, resolveAssetUrl } from "../assets.js";

const GRID_SIZE = 80;
const OVERVIEW_PADDING = 1.35;

function formatMeters(value) {
  if (value >= 10) return `${value.toFixed(1)} m`;
  if (value >= 1) return `${value.toFixed(2)} m`;
  return `${Math.round(value * 100)} cm`;
}

function measureAxis(size, axis) {
  if (axis === "longest") return Math.max(size.x, size.y, size.z);
  return size[axis];
}

export default class AllAssetsScene extends Phaser.Scene {
  constructor() {
    super("AllAssetsScene");
    this.elapsed = 0;
    this.isPlaying = true;
    this.cameraYaw = 0.75;
    this.cameraPitch = 0.28;
    this.cameraDistance = 45;
    this.cameraTarget = new THREE.Vector3(0, 0, 0);
    this.focusTween = null;
    this.entries = [];
    this.cleanupCallbacks = [];
  }

  create() {
    this.disposed = false;
    this.canvas = document.getElementById("three-canvas");
    this.status = document.getElementById("asset-status");
    this.assetList = document.getElementById("asset-list");
    this.overviewSummary = document.getElementById("overview-summary");

    this.scene3d = new THREE.Scene();
    this.scene3d.background = new THREE.Color("#082b3a");
    this.scene3d.fog = new THREE.Fog("#082b3a", 70, 180);
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.05, 400);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.addLighting();
    this.addEnvironment();
    this.bindControls();
    this.resize();
    this.loadAssets();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.dispose, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.dispose, this);
  }

  addLighting() {
    this.scene3d.add(new THREE.HemisphereLight(0xbde9ef, 0x173442, 2.1));

    const sun = new THREE.DirectionalLight(0xffdfb1, 3.6);
    sun.position.set(-20, 30, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 120 });
    this.scene3d.add(sun);

    const rim = new THREE.DirectionalLight(0x56cce4, 1.9);
    rim.position.set(16, 12, -20);
    this.scene3d.add(rim);
  }

  addEnvironment() {
    // Meter grid on the water plane, with brighter 5 m lines.
    this.grid = new THREE.Group();
    const fine = new THREE.GridHelper(GRID_SIZE, GRID_SIZE, 0x3f8c99, 0x2b6673);
    fine.material.transparent = true;
    fine.material.opacity = 0.32;
    const coarse = new THREE.GridHelper(GRID_SIZE, GRID_SIZE / 5, 0x7fd6d8, 0x5fb3b8);
    coarse.material.transparent = true;
    coarse.material.opacity = 0.5;
    coarse.position.y = 0.002;
    this.grid.add(fine, coarse);
    this.grid.position.y = 0.01;
    this.scene3d.add(this.grid);

    // Semi-transparent water surface so submerged assets stay visible.
    this.waterMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x0f5a70,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(GRID_SIZE * 2.5, GRID_SIZE * 2.5), this.waterMaterial);
    this.water.rotation.x = -Math.PI / 2;
    this.water.renderOrder = 2;
    this.scene3d.add(this.water);

    const seabed = new THREE.Mesh(
      new THREE.PlaneGeometry(GRID_SIZE * 2.5, GRID_SIZE * 2.5),
      new THREE.MeshStandardMaterial({ color: 0x0c3343, roughness: 0.9 }),
    );
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.y = -12;
    seabed.receiveShadow = true;
    this.scene3d.add(seabed);

    this.boxes = new THREE.Group();
    this.scene3d.add(this.boxes);
  }

  loadAssets() {
    const loader = new GLTFLoader();
    let pending = ASSETS.length;
    this.status.textContent = `${pending} ASSET BETÖLTÉSE…`;

    const finish = () => {
      pending -= 1;
      if (pending > 0) {
        this.status.textContent = `${pending} ASSET BETÖLTÉSE…`;
        return;
      }
      const ok = this.entries.length;
      const failed = ASSETS.length - ok;
      this.status.textContent = failed
        ? `${ok} ASSET BETÖLTVE · ${failed} HIBA`
        : `${ok} ASSET · KÖZÖS MÉRETARÁNY`;
      this.updateOverviewSummary();
      this.focusAll(false);
    };

    for (const definition of ASSETS) {
      const card = this.createCard(definition);
      const url = resolveAssetUrl(definition.file);
      if (!url) {
        this.markCardError(card, definition, new Error(`még nincs exportálva (${definition.file})`));
        finish();
        continue;
      }
      loader.load(
        url,
        (gltf) => {
          try {
            this.addAsset(definition, gltf, card);
          } catch (error) {
            this.markCardError(card, definition, error);
          }
          finish();
        },
        undefined,
        (error) => {
          this.markCardError(card, definition, error);
          finish();
        },
      );
    }
  }

  addAsset(definition, gltf, card) {
    const model = gltf.scene;
    model.name = definition.name;
    model.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
    });

    // Normalize to the registry's target size.
    const rawBounds = new THREE.Box3().setFromObject(model);
    const rawSize = rawBounds.getSize(new THREE.Vector3());
    const measured = measureAxis(rawSize, definition.size.axis);
    if (!Number.isFinite(measured) || measured <= 0) {
      throw new Error("A modellnek nincs érvényes mérete.");
    }
    const scale = definition.size.meters / measured;
    model.scale.setScalar(scale);
    const rawCenter = rawBounds.getCenter(new THREE.Vector3());
    model.position.set(-rawCenter.x * scale, -rawCenter.y * scale, -rawCenter.z * scale);

    // Pivot carries placement and rotation; the model inside is centered on it.
    const pivot = new THREE.Group();
    pivot.name = `${definition.id}-pivot`;
    pivot.add(model);
    pivot.rotation.y = definition.rotationY ?? 0;
    const [x, y, z] = definition.position ?? [0, 0, 0];
    const halfHeight = (rawSize.y * scale) / 2;
    const baseY = definition.anchor === "center" ? y : y + halfHeight;
    pivot.position.set(x, baseY, z);
    this.scene3d.add(pivot);

    const worldBounds = new THREE.Box3().setFromObject(pivot);
    const worldSize = worldBounds.getSize(new THREE.Vector3());
    const boxHelper = new THREE.Box3Helper(worldBounds.clone(), 0xf0c37f);
    boxHelper.material.transparent = true;
    boxHelper.material.opacity = 0.55;
    this.boxes.add(boxHelper);

    let mixer = null;
    let clipName = null;
    if (definition.animation && gltf.animations.length > 0) {
      const clip =
        typeof definition.animation === "string"
          ? THREE.AnimationClip.findByName(gltf.animations, definition.animation)
          : gltf.animations[0];
      if (clip) {
        mixer = new THREE.AnimationMixer(model);
        mixer.clipAction(clip).play();
        clipName = clip.name;
      }
    }

    const entry = {
      definition,
      pivot,
      baseY,
      mixer,
      clipName,
      boxHelper,
      size: worldSize,
      center: worldBounds.getCenter(new THREE.Vector3()),
      phase: this.entries.length * 1.7,
    };
    this.entries.push(entry);
    this.fillCard(card, entry);
  }

  createCard(definition) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "asset-card is-loading";
    card.dataset.assetId = definition.id;
    card.innerHTML = `
      <span class="card-kicker"></span>
      <strong></strong>
      <small class="card-dims">betöltés…</small>
      <span class="card-note"></span>`;
    card.querySelector(".card-kicker").textContent = definition.category ?? "Asset";
    card.querySelector("strong").textContent = definition.name;
    card.querySelector(".card-note").textContent = definition.note ?? "";
    this.assetList.append(card);
    return card;
  }

  fillCard(card, entry) {
    const { size, definition, clipName } = entry;
    card.classList.remove("is-loading");
    card.querySelector(".card-dims").textContent =
      `H ${formatMeters(size.x)} · M ${formatMeters(size.y)} · SZ ${formatMeters(size.z)}` +
      (clipName ? ` · ▶ ${clipName}` : "");
    card.title = `Célméret: ${formatMeters(definition.size.meters)} (${definition.size.axis} tengely)`;
  }

  markCardError(card, definition, error) {
    console.error(`Nem sikerült betölteni: ${definition.name}`, error);
    card.classList.remove("is-loading");
    card.classList.add("is-error");
    card.disabled = true;
    card.querySelector(".card-dims").textContent = `HIBA: ${error.message}`;
  }

  updateOverviewSummary() {
    if (this.entries.length < 2) {
      this.overviewSummary.textContent = `${this.entries.length} asset`;
      return;
    }
    const largest = this.entries.reduce((a, b) => (maxDim(a.size) > maxDim(b.size) ? a : b));
    const smallest = this.entries.reduce((a, b) => (maxDim(a.size) < maxDim(b.size) ? a : b));
    const ratio = maxDim(largest.size) / maxDim(smallest.size);
    this.overviewSummary.textContent =
      `${this.entries.length} asset · ${largest.definition.name} ≈ ${Math.round(ratio)}× ${smallest.definition.name}`;
  }

  focusAll(animate = true) {
    if (this.entries.length === 0) return;
    const bounds = new THREE.Box3();
    for (const entry of this.entries) bounds.expandByObject(entry.pivot);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    this.focusOn(sphere.center, sphere.radius * OVERVIEW_PADDING, animate);
    this.setActiveCard(null);
  }

  focusEntry(entry) {
    const radius = Math.max(entry.size.length() / 2, 0.4);
    this.focusOn(entry.center, radius * 2.2, true);
    this.setActiveCard(entry.definition.id);
  }

  focusOn(center, radius, animate) {
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const fitDistance = radius / Math.sin(fov / 2) / Math.min(1, this.camera.aspect);
    const toTarget = center.clone();
    const toDistance = THREE.MathUtils.clamp(fitDistance, 2, 160);
    if (!animate) {
      this.focusTween = null;
      this.cameraTarget.copy(toTarget);
      this.cameraDistance = toDistance;
      this.positionCamera();
      return;
    }
    // Advanced in update(); log-space distance keeps large zoom changes smooth.
    this.focusTween = {
      t: 0,
      duration: 0.9,
      fromTarget: this.cameraTarget.clone(),
      toTarget,
      fromLog: Math.log(this.cameraDistance),
      toLog: Math.log(toDistance),
    };
  }

  stepFocus(seconds) {
    const tween = this.focusTween;
    if (!tween) return;
    tween.t = Math.min(1, tween.t + seconds / tween.duration);
    const k = tween.t < 0.5 ? 4 * tween.t ** 3 : 1 - (-2 * tween.t + 2) ** 3 / 2;
    this.cameraTarget.lerpVectors(tween.fromTarget, tween.toTarget, k);
    this.cameraDistance = Math.exp(THREE.MathUtils.lerp(tween.fromLog, tween.toLog, k));
    this.positionCamera();
    if (tween.t >= 1) this.focusTween = null;
  }

  setActiveCard(id) {
    for (const card of document.querySelectorAll(".asset-card")) {
      card.classList.toggle("is-active", id === null ? card.id === "focus-all" : card.dataset.assetId === id);
    }
  }

  bindControls() {
    const listen = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      this.cleanupCallbacks.push(() => target.removeEventListener(type, handler, options));
    };

    const toggleChip = (id, apply) => {
      const chip = document.getElementById(id);
      const onClick = () => {
        const on = !chip.classList.contains("is-on");
        chip.classList.toggle("is-on", on);
        chip.setAttribute("aria-pressed", String(on));
        apply(on);
      };
      listen(chip, "click", onClick);
      return onClick;
    };

    toggleChip("toggle-grid", (on) => (this.grid.visible = on));
    toggleChip("toggle-water", (on) => (this.water.visible = on));
    toggleChip("toggle-boxes", (on) => (this.boxes.visible = on));
    const togglePlay = toggleChip("toggle-play", (on) => (this.isPlaying = on));

    listen(document.getElementById("focus-all"), "click", () => this.focusAll(true));
    listen(this.assetList, "click", (event) => {
      const card = event.target.closest(".asset-card");
      const entry = this.entries.find((item) => item.definition.id === card?.dataset.assetId);
      if (entry) this.focusEntry(entry);
    });

    listen(this.canvas, "pointerdown", (event) => {
      this.dragPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    });
    listen(this.canvas, "pointermove", (event) => {
      if (!this.dragPointer || this.dragPointer.id !== event.pointerId) return;
      const dx = event.clientX - this.dragPointer.x;
      const dy = event.clientY - this.dragPointer.y;
      this.dragPointer.x = event.clientX;
      this.dragPointer.y = event.clientY;
      this.cameraYaw += dx * 0.005;
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch - dy * 0.004, -0.6, 1.4);
      this.positionCamera();
    });
    const onPointerUp = (event) => {
      if (this.dragPointer?.id === event.pointerId) this.dragPointer = null;
    };
    listen(this.canvas, "pointerup", onPointerUp);
    listen(this.canvas, "pointercancel", onPointerUp);
    listen(
      this.canvas,
      "wheel",
      (event) => {
        event.preventDefault();
        this.focusTween = null;
        this.cameraDistance = THREE.MathUtils.clamp(
          this.cameraDistance * Math.exp(event.deltaY * 0.0012),
          1.2,
          160,
        );
        this.positionCamera();
      },
      { passive: false },
    );
    listen(window, "resize", () => this.resize());
    listen(window, "keydown", (event) => {
      if (event.code !== "Space" || event.repeat) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      togglePlay();
    });
  }

  positionCamera() {
    const horizontal = this.cameraDistance * Math.cos(this.cameraPitch);
    this.camera.position.set(
      this.cameraTarget.x + Math.sin(this.cameraYaw) * horizontal,
      this.cameraTarget.y + this.cameraDistance * Math.sin(this.cameraPitch),
      this.cameraTarget.z + Math.cos(this.cameraYaw) * horizontal,
    );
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

  update(time, delta) {
    if (!this.renderer) return;
    const seconds = delta / 1000;
    this.stepFocus(seconds);
    if (this.isPlaying) {
      this.elapsed += seconds;
      for (const entry of this.entries) {
        entry.mixer?.update(seconds);
        const bob = entry.definition.bob;
        if (bob) {
          entry.pivot.position.y =
            entry.baseY + Math.sin(this.elapsed * bob.speed + entry.phase) * bob.amplitude;
        }
      }
    }
    this.renderer.render(this.scene3d, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.focusTween = null;
    for (const cleanup of this.cleanupCallbacks.splice(0)) cleanup();
    for (const entry of this.entries) entry.mixer?.stopAllAction();
    this.scene3d?.traverse((object) => {
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material?.dispose();
    });
    this.renderer?.dispose();
    this.renderer = null;
  }
}

function maxDim(size) {
  return Math.max(size.x, size.y, size.z);
}
