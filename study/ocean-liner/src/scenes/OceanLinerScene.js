import Phaser from "phaser";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import shipModelUrl from "../../../../assets/ocean-liner.glb?url";

const SHIP_LENGTH = 10.16; // 12.7 × 0.8 — one fifth smaller
const CAMERA_TARGET = new THREE.Vector3(0, 1.8, 0);

export default class OceanLinerScene extends Phaser.Scene {
  constructor() {
    super("OceanLinerScene");
    this.elapsed = 0;
    this.isMoving = true;
    this.motionSpeed = 1;
    this.cameraYaw = 0.68;
    this.cameraPitch = 0.31;
    this.cameraDistance = 19;
    this.cleanupCallbacks = [];
  }

  create() {
    this.disposed = false;
    this.canvas = document.getElementById("three-canvas");
    this.status = document.getElementById("asset-status");
    this.motionButton = document.getElementById("toggle-motion");
    this.speedInput = document.getElementById("speed");
    this.speedValue = document.getElementById("speed-value");
    this.playbackFill = document.querySelector(".playback-fill");

    this.scene3d = new THREE.Scene();
    this.scene3d.background = new THREE.Color("#092d3b");
    this.scene3d.fog = new THREE.Fog("#092d3b", 20, 72);
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 160);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.addLighting();
    this.addWater();
    this.addSeaDetails();
    this.bindControls();
    this.resize();
    this.loadShip();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.dispose, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.dispose, this);
  }

  addLighting() {
    this.scene3d.add(new THREE.HemisphereLight(0xbde9ef, 0x193740, 2.0));

    const sun = new THREE.DirectionalLight(0xffdfb1, 3.8);
    sun.position.set(-7, 13, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    this.scene3d.add(sun);

    const coolRim = new THREE.DirectionalLight(0x56cce4, 2.1);
    coolRim.position.set(6, 7, -9);
    this.scene3d.add(coolRim);

    const deckFill = new THREE.PointLight(0xffbd71, 20, 25);
    deckFill.position.set(-1, 4.2, 1);
    this.scene3d.add(deckFill);
  }

  addWater() {
    const geometry = new THREE.PlaneGeometry(220, 220, 48, 48);
    this.baseWaterPositions = geometry.attributes.position.clone();
    this.waterMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x0d5369,
      roughness: 0.3,
      metalness: 0.16,
      clearcoat: 0.65,
      clearcoatRoughness: 0.28,
    });
    this.water = new THREE.Mesh(geometry, this.waterMaterial);
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = 0;
    this.water.receiveShadow = true;
    this.scene3d.add(this.water);

    const wakeMaterial = new THREE.MeshBasicMaterial({
      color: 0x7ad5dc,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.wake = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.42, 72), wakeMaterial);
    this.wake.rotation.x = -Math.PI / 2;
    this.wake.position.set(0, 0.018, 0);
    this.wake.scale.set(1, 2.2, 1);
    this.scene3d.add(this.wake);
  }

  addSeaDetails() {
    const bubbleMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x8be4e6,
      roughness: 0.12,
      transmission: 0.7,
      transparent: true,
      opacity: 0.42,
      clearcoat: 1,
    });
    const bubbleGeometry = new THREE.SphereGeometry(0.055, 16, 10);
    this.bubbles = [];

    for (let index = 0; index < 19; index += 1) {
      const bubble = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
      bubble.position.set(
        Math.sin(index * 5.3) * (8 + (index % 4)),
        0.35 + ((index * 0.63) % 4.8),
        Math.cos(index * 3.7) * (6 + (index % 5)),
      );
      bubble.scale.setScalar(0.55 + ((index * 7) % 8) / 10);
      bubble.userData.baseX = bubble.position.x;
      bubble.userData.phase = index * 1.13;
      this.scene3d.add(bubble);
      this.bubbles.push(bubble);
    }

    const sunGlow = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 28, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffc97d,
        transparent: true,
        opacity: 0.76,
      }),
    );
    sunGlow.position.set(-11, 12, -20);
    this.scene3d.add(sunGlow);
  }

  loadShip() {
    this.status.textContent = "SS NORTHSTAR BETÖLTÉSE…";
    new GLTFLoader().load(
      shipModelUrl,
      (gltf) => {
        this.ship = gltf.scene;
        this.ship.name = "SS Northstar";
        this.ship.traverse((object) => {
          if (!object.isMesh) return;
          object.castShadow = true;
          object.receiveShadow = true;
          if (object.material) object.material.needsUpdate = true;
        });

        const bounds = new THREE.Box3().setFromObject(this.ship);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        if (!Number.isFinite(size.x) || size.x <= 0) {
          this.showModelError(new Error("A hajómodell mérete nem érvényes."));
          return;
        }

        const scale = SHIP_LENGTH / size.x;
        this.ship.scale.setScalar(scale);
        this.ship.position.set(
          -center.x * scale,
          -bounds.min.y * scale + 0.045,
          -center.z * scale,
        );
        this.shipBaseY = this.ship.position.y;
        this.scene3d.add(this.ship);
        this.status.textContent = "SS NORTHSTAR · INDULÁSRA KÉSZ";
      },
      undefined,
      (error) => this.showModelError(error),
    );
  }

  showModelError(error) {
    console.error("Nem sikerült betölteni az óceánjáró GLB modelljét.", error);
    this.status.textContent = `HIBA: ${error.message}`;
  }

  bindControls() {
    const toggleMotion = () => {
      this.isMoving = !this.isMoving;
      this.motionButton.classList.toggle("is-playing", this.isMoving);
      this.motionButton.setAttribute(
        "aria-label",
        this.isMoving ? "Hajómozgás szüneteltetése" : "Hajómozgás folytatása",
      );
      this.status.textContent = this.isMoving
        ? "SS NORTHSTAR · NYÍLT VÍZEN"
        : "SS NORTHSTAR · NYUGODT VÍZ";
    };

    const changeSpeed = () => {
      this.motionSpeed = Number(this.speedInput.value);
      this.speedValue.value = `${this.motionSpeed.toFixed(1)}×`;
    };

    const onPointerDown = (event) => {
      this.dragPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event) => {
      if (!this.dragPointer || this.dragPointer.id !== event.pointerId) return;
      const dx = event.clientX - this.dragPointer.x;
      const dy = event.clientY - this.dragPointer.y;
      this.dragPointer.x = event.clientX;
      this.dragPointer.y = event.clientY;
      this.cameraYaw += dx * 0.005;
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch - dy * 0.004, 0.08, 0.88);
      this.positionCamera();
    };

    const onPointerUp = (event) => {
      if (this.dragPointer?.id === event.pointerId) this.dragPointer = null;
    };

    const onWheel = (event) => {
      event.preventDefault();
      this.cameraDistance = THREE.MathUtils.clamp(
        this.cameraDistance + event.deltaY * 0.012,
        11,
        31,
      );
      this.positionCamera();
    };

    const onResize = () => this.resize();
    const onKeyDown = (event) => {
      if (event.code !== "Space" || event.repeat) return;
      if (event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      toggleMotion();
    };

    this.motionButton.addEventListener("click", toggleMotion);
    this.speedInput.addEventListener("input", changeSpeed);
    this.canvas.addEventListener("pointerdown", onPointerDown);
    this.canvas.addEventListener("pointermove", onPointerMove);
    this.canvas.addEventListener("pointerup", onPointerUp);
    this.canvas.addEventListener("pointercancel", onPointerUp);
    this.canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKeyDown);

    this.cleanupCallbacks.push(
      () => this.motionButton.removeEventListener("click", toggleMotion),
      () => this.speedInput.removeEventListener("input", changeSpeed),
      () => this.canvas.removeEventListener("pointerdown", onPointerDown),
      () => this.canvas.removeEventListener("pointermove", onPointerMove),
      () => this.canvas.removeEventListener("pointerup", onPointerUp),
      () => this.canvas.removeEventListener("pointercancel", onPointerUp),
      () => this.canvas.removeEventListener("wheel", onWheel),
      () => window.removeEventListener("resize", onResize),
      () => window.removeEventListener("keydown", onKeyDown),
    );
  }

  positionCamera() {
    const horizontalDistance = this.cameraDistance * Math.cos(this.cameraPitch);
    this.camera.position.set(
      Math.sin(this.cameraYaw) * horizontalDistance,
      CAMERA_TARGET.y + this.cameraDistance * Math.sin(this.cameraPitch),
      Math.cos(this.cameraYaw) * horizontalDistance,
    );
    this.camera.lookAt(CAMERA_TARGET);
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
    const seconds = delta / 1000;
    if (this.isMoving) this.elapsed += seconds * this.motionSpeed;

    const positions = this.water.geometry.attributes.position;
    for (let index = 0; index < positions.count; index += 1) {
      const x = this.baseWaterPositions.getX(index);
      const z = this.baseWaterPositions.getY(index);
      const wave =
        Math.sin(x * 0.105 + this.elapsed * 0.72) *
        Math.cos(z * 0.12 - this.elapsed * 0.55);
      positions.setZ(index, wave * 0.055);
    }
    positions.needsUpdate = true;
    this.water.geometry.computeVertexNormals();

    if (this.ship && this.isMoving) {
      this.ship.position.y = this.shipBaseY + Math.sin(this.elapsed * 1.15) * 0.035;
      this.ship.rotation.z = Math.sin(this.elapsed * 0.56) * 0.009;
      this.ship.rotation.y = Math.sin(this.elapsed * 0.19) * 0.018;
      this.wake.rotation.z = Math.sin(this.elapsed * 0.22) * 0.12;
    }

    for (const bubble of this.bubbles) {
      bubble.position.y =
        0.35 + ((this.elapsed * 0.25 + bubble.userData.phase) % 4.8);
      bubble.position.x =
        bubble.userData.baseX + Math.sin(this.elapsed * 0.42 + bubble.userData.phase) * 0.12;
    }

    this.playbackFill.style.transform = `scaleX(${(time % 1200) / 1200})`;
    this.renderer.render(this.scene3d, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const cleanup of this.cleanupCallbacks.splice(0)) cleanup();
    if (this.scene3d) {
      this.scene3d.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) {
          for (const material of Array.isArray(object.material)
            ? object.material
            : [object.material]) {
            material.dispose();
          }
        }
      });
    }
    this.renderer?.dispose();
    this.renderer = null;
  }
}
