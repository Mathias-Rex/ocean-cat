import Phaser from "phaser";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import sharkModelUrl from "../../../../assets/gray-reef-shark.glb?url";

const SHARK_LENGTH = 5.3;
const CAMERA_TARGET = new THREE.Vector3(-0.15, 1.15, 0);

export default class GrayReefSharkScene extends Phaser.Scene {
  constructor() {
    super("GrayReefSharkScene");
    this.isPlaying = true;
    this.playbackSpeed = 1;
    this.elapsed = 0;
    this.cameraYaw = -0.42;
    this.cameraPitch = 0.18;
    this.cameraDistance = 8.4;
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
    this.scene3d.background = new THREE.Color("#082d3b");
    this.scene3d.fog = new THREE.Fog("#082d3b", 9, 28);
    this.camera = new THREE.PerspectiveCamera(37, 1, 0.1, 70);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.13;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));

    this.addLighting();
    this.addSeaFloor();
    this.addBubbles();
    this.bindControls();
    this.resize();
    this.loadShark();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.dispose, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.dispose, this);
  }

  addLighting() {
    this.scene3d.add(new THREE.HemisphereLight(0xb7ecf0, 0x15313b, 2.1));

    const key = new THREE.DirectionalLight(0xe0f3db, 3.2);
    key.position.set(-5, 6, 6);
    this.scene3d.add(key);

    const rim = new THREE.DirectionalLight(0x43c5db, 2.6);
    rim.position.set(4, 3, -6);
    this.scene3d.add(rim);

    const warmFill = new THREE.PointLight(0xffc77d, 15, 10);
    warmFill.position.set(-4, 1.5, 3);
    this.scene3d.add(warmFill);
  }

  addSeaFloor() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({
        color: 0x123e4b,
        roughness: 0.8,
        metalness: 0.02,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.1;
    this.scene3d.add(floor);

    const sandPatch = new THREE.Mesh(
      new THREE.CircleGeometry(3.1, 72),
      new THREE.MeshStandardMaterial({
        color: 0x947d55,
        roughness: 0.92,
        transparent: true,
        opacity: 0.28,
      }),
    );
    sandPatch.rotation.x = -Math.PI / 2;
    sandPatch.position.set(0, -0.07, 0);
    this.scene3d.add(sandPatch);
  }

  addBubbles() {
    const material = new THREE.MeshPhysicalMaterial({
      color: 0x74d9df,
      roughness: 0.12,
      transmission: 0.72,
      transparent: true,
      opacity: 0.48,
      clearcoat: 1,
    });
    const geometry = new THREE.SphereGeometry(0.055, 16, 10);
    this.bubbles = [];

    for (let index = 0; index < 17; index += 1) {
      const bubble = new THREE.Mesh(geometry, material);
      bubble.position.set(
        Math.sin(index * 7.3) * (1.7 + (index % 3) * 0.3),
        0.2 + ((index * 0.61) % 4),
        Math.cos(index * 4.7) * 1.9,
      );
      bubble.scale.setScalar(0.55 + ((index * 11) % 7) / 10);
      bubble.userData.baseX = bubble.position.x;
      bubble.userData.phase = index * 0.92;
      this.scene3d.add(bubble);
      this.bubbles.push(bubble);
    }
  }

  loadShark() {
    this.status.textContent = "ZÁTONYCÁPA BETÖLTÉSE…";
    new GLTFLoader().load(
      sharkModelUrl,
      (gltf) => {
        this.shark = gltf.scene;
        this.shark.name = "GrayReefShark";
        this.shark.traverse((object) => {
          if (!object.isMesh) return;
          object.castShadow = true;
          object.receiveShadow = true;
          if (object.material) object.material.needsUpdate = true;
        });

        const bounds = new THREE.Box3().setFromObject(this.shark);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        if (!Number.isFinite(size.x) || size.x <= 0) {
          this.showModelError(new Error("A cápa modellmérete nem érvényes."));
          return;
        }

        const scale = SHARK_LENGTH / size.x;
        this.shark.scale.setScalar(scale);
        this.shark.position.set(
          -center.x * scale,
          -bounds.min.y * scale + 0.04,
          -center.z * scale,
        );
        this.scene3d.add(this.shark);

        if (gltf.animations.length === 0) {
          this.showModelError(new Error("A GLB nem tartalmaz cápaanimációt."));
          return;
        }
        this.mixer = new THREE.AnimationMixer(this.shark);
        this.clip = gltf.animations[0];
        this.action = this.mixer.clipAction(this.clip);
        this.action.setLoop(THREE.LoopRepeat, Infinity);
        this.action.play();
        this.status.textContent = `ANIMÁCIÓ FUT · ${this.clip.name || "Shark Swim"}`;
      },
      undefined,
      (error) => this.showModelError(error),
    );
  }

  showModelError(error) {
    console.error("Nem sikerült betölteni az animált cápa GLB modelljét.", error);
    this.status.textContent = `HIBA: ${error.message}`;
  }

  bindControls() {
    const togglePlayback = () => {
      this.isPlaying = !this.isPlaying;
      if (this.action) this.action.paused = !this.isPlaying;
      this.playButton.classList.toggle("is-playing", this.isPlaying);
      this.playButton.setAttribute(
        "aria-label",
        this.isPlaying ? "Animáció szüneteltetése" : "Animáció folytatása",
      );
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
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch - dy * 0.004, -0.05, 0.75);
      this.positionCamera();
    };
    const onPointerUp = (event) => {
      if (this.dragPointer?.id === event.pointerId) this.dragPointer = null;
    };
    const onWheel = (event) => {
      event.preventDefault();
      this.cameraDistance = THREE.MathUtils.clamp(
        this.cameraDistance + event.deltaY * 0.006,
        5.5,
        14,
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
      bubble.position.y = 0.2 + ((this.elapsed * 0.4 + bubble.userData.phase) % 4);
      bubble.position.x =
        bubble.userData.baseX + Math.sin(this.elapsed * 0.64 + bubble.userData.phase) * 0.08;
    }

    this.playbackFill.style.transform = `scaleX(${(time % 1000) / 1000})`;
    this.renderer.render(this.scene3d, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const cleanup of this.cleanupCallbacks.splice(0)) cleanup();
    this.mixer?.stopAllAction();
    this.scene3d?.traverse((object) => {
      object.geometry?.dispose();
      if (object.material) {
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material]) {
          material.dispose();
        }
      }
    });
    this.renderer?.dispose();
    this.renderer = null;
  }
}
