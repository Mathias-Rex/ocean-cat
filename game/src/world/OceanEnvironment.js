import * as THREE from "three";
import { ENVIRONMENT as ENV, WORLD } from "../config/tuning.js";

const SIDE_MARGIN = 3000;
const SKY_HEIGHT = 6000;
const SKY_WIDTH = 9000;

function smoothstep(edge0, edge1, value) {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Height of the seabed above `WORLD.seabedY` (Three.js units, up is positive) at Three.js x and plane z.
 * Deterministic rolling dunes, flat at the play plane; decorations use it to stand on the dunes.
 */
export function seabedHeight(x, z) {
  const farness = smoothstep(40, 700, -z);
  const dunes =
    Math.sin(x * 0.006 + z * 0.004) * 0.55 +
    Math.sin(x * 0.017 - z * 0.011) * 0.3 +
    Math.sin(x * 0.041 + z * 0.023) * 0.15;
  return dunes * ENV.seabedRoughness * (0.25 + farness * 2.5) * smoothstep(0, 60, Math.abs(z));
}

/**
 * Static and animated scenery behind the play plane: a seabed and a water surface that recede along -Z
 * and fade into the water colour through the scene fog, plus a sky backdrop above the surface line.
 */
export default class OceanEnvironment {
  constructor(parent, toWorld) {
    this.toWorld = toWorld;
    this.group = new THREE.Group();
    this.group.name = "ocean-environment";
    parent.add(this.group);
    this.surfaceWorldY = toWorld(0, WORLD.surfaceY).y;
    this.seabedWorldY = toWorld(0, WORLD.seabedY).y;
    this.createSeabed();
    this.createSurface();
    this.createSky();
  }

  planeGeometry(width, zFront, zBack, segmentsX, segmentsZ) {
    const depth = zFront - zBack;
    const geometry = new THREE.PlaneGeometry(width, depth, segmentsX, segmentsZ);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, 0, zFront - depth / 2);
    return geometry;
  }

  createSeabed() {
    const width = WORLD.width + SIDE_MARGIN * 2;
    const geometry = this.planeGeometry(width, ENV.seabedFrontExtent, -ENV.backExtent, 160, 70);
    const positions = geometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    const near = new THREE.Color(ENV.sandNear);
    const far = new THREE.Color(ENV.sandFar);
    const color = new THREE.Color();
    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      positions.setY(i, seabedHeight(x, z));
      color.copy(near).lerp(far, smoothstep(0, ENV.backExtent * 0.6, -z));
      colors.set([color.r, color.g, color.b], i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    this.seabed = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.seabed.position.set(0, this.seabedWorldY, 0);
    this.group.add(this.seabed);
  }

  createSurface() {
    const width = WORLD.width + SIDE_MARGIN * 2;
    const geometry = this.planeGeometry(width, 0, -ENV.backExtent, 140, 56);
    this.surfaceBase = Float32Array.from(geometry.attributes.position.array);
    const material = new THREE.MeshBasicMaterial({ color: ENV.surfaceColor, side: THREE.DoubleSide });
    this.surface = new THREE.Mesh(geometry, material);
    this.surface.position.set(0, this.surfaceWorldY, 0);
    this.surface.frustumCulled = false;
    this.group.add(this.surface);
  }

  createSky() {
    const geometry = new THREE.PlaneGeometry(SKY_WIDTH, SKY_HEIGHT, 1, 12);
    const positions = geometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    const top = new THREE.Color(ENV.skyTop);
    const horizon = new THREE.Color(ENV.skyHorizon);
    const color = new THREE.Color();
    for (let i = 0; i < positions.count; i += 1) {
      color.copy(horizon).lerp(top, smoothstep(-SKY_HEIGHT / 2, -SKY_HEIGHT / 2 + 900, positions.getY(i)));
      colors.set([color.r, color.g, color.b], i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.sky = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false }),
    );
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.group.add(this.sky);
  }

  update(elapsedSeconds, camera) {
    const positions = this.surface.geometry.attributes.position;
    const base = this.surfaceBase;
    const amplitude = ENV.waveAmplitude;
    for (let i = 0; i < positions.count; i += 1) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      const wave =
        Math.sin(x * 0.012 + elapsedSeconds * 1.3) * 0.6 + Math.sin(x * 0.027 - elapsedSeconds * 0.9 + z * 0.01) * 0.4;
      positions.setY(i, wave * amplitude * (1 + smoothstep(0, 1500, -z) * 3));
    }
    positions.needsUpdate = true;

    // Keep the far sky's lower edge projected exactly onto the near surface line, so the sky only
    // shows above the water and never through it.
    const distance = camera.position.z + ENV.skyDistance;
    const scale = distance / camera.position.z;
    const skyBottom = camera.position.y + (this.surfaceWorldY - camera.position.y) * scale;
    this.sky.position.set(camera.position.x, skyBottom + SKY_HEIGHT / 2, -ENV.skyDistance);
  }

  destroy() {
    this.group.traverse((child) => {
      child.geometry?.dispose();
      child.material?.dispose();
    });
    this.group.removeFromParent();
  }
}
