import Phaser from "phaser";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import catModelUrl from "../../rusty-aquarium-cat.glb?url";

const MODEL_TARGET_SIZE = 4.7;
const CAMERA_TARGET = new THREE.Vector3(0, 1.05, 0);

export default class RustyCatScene extends Phaser.Scene {
  constructor() {
    super("RustyCatScene");
    this.isPlaying = true;
    this.playbackSpeed = 1;
    this.elapsed = 0;
    this.cameraYaw = 0.48;
    this.cameraPitch = 0.22;
    this.cameraDistance = 7.3;
    this.cleanupCallbacks = [];
  }

  create() {
    this.disposed = false;
    this.canvas = document.getElementById("three-canvas");
    this.status = document.getElementById("asset-status");
    this.playButton = document.getElementById("toggle-play");
    this.speedInput = document.getElementById("speed");
    this.speedValue = document.getElementById("speed-value");
    this.playbackFill = document.querySelector(".playback-fill");

    this.scene3d = new THREE.Scene();
    this.scene3d.background = new THREE.Color("#082b3a");
    this.scene3d.fog = new THREE.Fog("#082b3a", 9, 24);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.addLighting();
    this.addSeafloor();
    this.addBubbles();
    this.bindControls();
    this.resize();
    this.loadCharacter();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.dispose, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.dispose, this);
  }

  addLighting() {
    this.scene3d.add(new THREE.HemisphereLight(0xa6ecff, 0x123142, 2.1));

    const key = new THREE.DirectionalLight(0xffdfb4, 3.2);
    key.position.set(-4, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    this.scene3d.add(key);

    const rim = new THREE.DirectionalLight(0x45d9ef, 2.0);
    rim.position.set(4, 4, -5);
    this.scene3d.add(rim);

    const fill = new THREE.PointLight(0x2d99ca, 12, 12);
    fill.position.set(-3, 1.5, 3);
    this.scene3d.add(fill);
  }

  addSeafloor() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({
        color: 0x123c4e,
        roughness: 0.82,
        metalness: 0.03,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.08;
    floor.receiveShadow = true;
    this.scene3d.add(floor);

    const platform = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 80),
      new THREE.MeshStandardMaterial({
        color: 0x1b5264,
        roughness: 0.8,
        transparent: true,
        opacity: 0.38,
      }),
    );
    platform.rotation.x = -Math.PI / 2;
    platform.position.y = -0.055;
    this.scene3d.add(platform);
  }

  addBubbles() {
    const material = new THREE.MeshPhysicalMaterial({
      color: 0x7ae8f0,
      roughness: 0.08,
      metalness: 0.08,
      transmission: 0.78,
      thickness: 0.15,
      transparent: true,
      opacity: 0.45,
      clearcoat: 1,
    });
    const geometry = new THREE.SphereGeometry(0.055, 18, 12);
    this.bubbles = [];

    for (let index = 0; index < 17; index += 1) {
      const bubble = new THREE.Mesh(geometry, material);
      bubble.position.set(
        Math.sin(index * 7.7) * (1.8 + (index % 4) * 0.24),
        0.2 + ((index * 0.71) % 4),
        Math.cos(index * 4.3) * 1.8,
      );
      bubble.scale.setScalar(0.5 + ((index * 13) % 8) / 10);
      bubble.userData.baseX = bubble.position.x;
      bubble.userData.phase = index * 0.83;
      this.scene3d.add(bubble);
      this.bubbles.push(bubble);
    }
  }

  loadCharacter() {
    this.status.textContent = "Rozsdás akváriumos macska betöltése…";
    new GLTFLoader().load(
      catModelUrl,
      (gltf) => {
        this.model = gltf.scene;
        this.model.name = "RustyAquariumCat";
        this.model.rotation.y = Math.PI / 2;
        this.model.traverse((object) => {
          if (!object.isMesh) return;
          object.castShadow = true;
          object.receiveShadow = true;
          if (object.material) {
            object.material.needsUpdate = true;
          }
        });

        const bounds = new THREE.Box3().setFromObject(this.model);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        const longestSide = Math.max(size.x, size.y, size.z);
        if (!Number.isFinite(longestSide) || longestSide <= 0) {
          this.showModelError(new Error("A GLB modellnek nincs érvényes mérete."));
          return;
        }

        const scale = MODEL_TARGET_SIZE / longestSide;
        this.model.scale.setScalar(scale);
        this.model.position.set(
          -center.x * scale,
          -bounds.min.y * scale + 0.02,
          -center.z * scale,
        );
        this.scene3d.add(this.model);

        this.mixer = new THREE.AnimationMixer(this.model);
        if (gltf.animations.length === 0) {
          this.showModelError(new Error("A GLB nem tartalmaz lejátszható úszó animációt."));
          return;
        }
        this.clips = gltf.animations;
        this.action = this.mixer.clipAction(gltf.animations[0]);
        this.action.setLoop(THREE.LoopRepeat, Infinity);
        this.action.play();
        this.status.textContent = `ANIMÁCIÓ FUT · ${gltf.animations[0].name || "Swim Loop"}`;
      },
      undefined,
      (error) => this.showModelError(error),
    );
  }

  showModelError(error) {
    console.error("Nem sikerült betölteni az rozsdás akváriumos macska GLB modelljét.", error);
    this.status.textContent = `HIBA: ${error.message}`;
  }

  bindControls() {
    const togglePlayback = () => {
      this.isPlaying = !this.isPlaying;
      if (this.action) {
        if (this.isPlaying) this.action.paused = false;
        else this.action.paused = true;
      }
      this.playButton.setAttribute(
        "aria-label",
        this.isPlaying ? "Animáció szüneteltetése" : "Animáció folytatása",
      );
      this.playButton.classList.toggle("is-playing", this.isPlaying);
      this.status.textContent = this.isPlaying ? "ANIMÁCIÓ FUT" : "ANIMÁCIÓ SZÜNETEL";
    };

    const changeSpeed = () => {
      this.playbackSpeed = Number(this.speedInput.value);
      this.speedValue.value = `${this.playbackSpeed.toFixed(1)}×`;
      if (this.action) this.action.timeScale = this.playbackSpeed;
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
      this.cameraYaw += dx * 0.006;
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch - dy * 0.004, -0.05, 0.8);
      this.positionCamera();
    };

    const onPointerUp = (event) => {
      if (this.dragPointer?.id === event.pointerId) this.dragPointer = null;
    };

    const onWheel = (event) => {
      event.preventDefault();
      this.cameraDistance = THREE.MathUtils.clamp(
        this.cameraDistance + event.deltaY * 0.004,
        4.8,
        11,
      );
      this.positionCamera();
    };

    const onResize = () => this.resize();
    const onKeyDown = (event) => {
      if (event.code !== "Space" || event.repeat) return;
      if (event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      togglePlayback();
    };

    this.playButton.addEventListener("click", togglePlayback);
    this.speedInput.addEventListener("input", changeSpeed);
    this.canvas.addEventListener("pointerdown", onPointerDown);
    this.canvas.addEventListener("pointermove", onPointerMove);
    this.canvas.addEventListener("pointerup", onPointerUp);
    this.canvas.addEventListener("pointercancel", onPointerUp);
    this.canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKeyDown);

    this.cleanupCallbacks.push(
      () => this.playButton.removeEventListener("click", togglePlayback),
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
    this.elapsed += seconds;
    if (this.mixer && this.isPlaying) {
      this.mixer.update(seconds * this.playbackSpeed);
    }

    for (const bubble of this.bubbles) {
      bubble.position.y = 0.2 + ((this.elapsed * 0.42 + bubble.userData.phase) % 4);
      bubble.position.x =
        bubble.userData.baseX + Math.sin(this.elapsed * 0.7 + bubble.userData.phase) * 0.08;
    }

    this.playbackFill.style.transform = `scaleX(${(time % 1000) / 1000})`;
    this.renderer.render(this.scene3d, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const cleanup of this.cleanupCallbacks.splice(0)) cleanup();
    if (this.mixer) this.mixer.stopAllAction();
    if (this.scene3d) {
      this.scene3d.traverse((object) => {
        if (object.geometry && object.geometry !== this.model?.geometry) {
          object.geometry.dispose();
        }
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
