# 08 – Óceáni környezet, kamera, mélységi sötétedés, hajó ringása

## 8.1 A „szürkéskék doboz” a vízen

**Tünet:** a vízen egy éles szélű, a háttértől eltérő színű téglalap látszott.

**Ok:** az `EnvironmentEntity` (x = 0, y = 0) vizuálja a teljes környezeti csoport volt. A `syncVisual()` minden képkockán `toWorld(0, 0)` = (−1920, 720) pozícióba tette, így az egész környezet fél pályányival balra fel csúszott. A vízsík egyik sarka így a pálya közepén látszott.

**Megoldás:** az `EnvironmentEntity` megmaradt Phaser-tulajdonosnak (a spec szerint minden világobjektumnak van Phaser-objektuma), de nincs vizuálja. A környezetet a `ThreeWorld` saját `OceanEnvironment` példánya rajzolja.

```js
// game/src/entities/Actors.js
export class EnvironmentEntity extends WorldEntity {
  constructor(scene) {
    super(scene, "environment", 0, 0, { collisionEnabled: false }); // nincs visual → syncVisual nem mozgat semmit
  }
}
```

Ugyanitt még egy hasonló „doboz” volt: a zacskó és a telefon modell helyett halványkék, illetve sötét dobozként jelent meg ([05](05-model-scale-and-assets.md)).

## 8.2 Perspektivikus kamera, amely a játéksíkon pontos

A spec szerint a távolba nyúló tengerfenéknek és vízfelszínnek egyre kevésbé kell látszania. Ortografikus, szemből néző kamerával a vízszintes síkok élükkel látszanak, a mélység nem érzékelhető. Ezért a kamera keskeny látószögű perspektivikus kamera, úgy beállítva, hogy a **z = 0 játéksík pontosan 720 px magas** legyen, mint korábban:

```js
// game/src/world/ThreeWorld.js
const fov = THREE.MathUtils.radToDeg(2 * Math.atan(VIEW.height / 2 / ENV.cameraDistance)); // ENV.cameraDistance = 1400
this.camera = new THREE.PerspectiveCamera(fov, VIEW.width / VIEW.height, 10, ENV.cameraDistance + ENV.skyDistance + 1000);
this.camera.position.set(0, 0, ENV.cameraDistance); // alapból a -Z irányba néz, lookAt nem kell

resize() {
  this.camera.aspect = width / height;   // szélesebb képernyőn vízszintesen többet lát
  this.camera.updateProjectionMatrix();
  this.renderer.setSize(width, height, false);
}

update(deltaSeconds, { cameraX, cameraY, focusX, focusY, depth }) {
  const cameraWorld = this.toWorld(cameraX, cameraY);
  this.camera.position.x = cameraWorld.x;
  this.camera.position.y = cameraWorld.y;
  // ...
}
```

A játéksíkon minden pixelpontos; a dekorációk z ≠ 0 síkjai enyhe parallaxot kapnak.

## 8.3 `OceanEnvironment`: tengerfenék, vízfelszín, ég

Fájl: `game/src/world/OceanEnvironment.js`. Minden sík a játéksíktól a `-Z` irányba nyúlik (`ENV.backExtent = 3200`), a köd tünteti el őket.

```js
// Vízszintes sík a z ∈ [zBack, zFront] tartományban
planeGeometry(width, zFront, zBack, segmentsX, segmentsZ) {
  const depth = zFront - zBack;
  const geometry = new THREE.PlaneGeometry(width, depth, segmentsX, segmentsZ);
  geometry.rotateX(-Math.PI / 2);                 // XY → XZ (normál +Y)
  geometry.translate(0, 0, zFront - depth / 2);
  return geometry;
}
```

**Tengerfenék:** dűnék determinisztikus szinuszokkal. A játéksík közelében lapos, hogy a dekorációk és a sünök ne lebegjenek. Előre is kinyúlik (`seabedFrontExtent = 560`), így a képernyő alját is kitölti, és a játéksík előtti dekorációs síkok ([09](09-seabed-decoration-layers.md)) is talajon állnak.

```js
function seabedHeight(x, z) {
  const farness = smoothstep(40, 700, -z);
  const dunes = Math.sin(x * 0.006 + z * 0.004) * 0.55 + Math.sin(x * 0.017 - z * 0.011) * 0.3 + Math.sin(x * 0.041 + z * 0.023) * 0.15;
  return dunes * ENV.seabedRoughness * (0.25 + farness * 2.5) * smoothstep(0, 60, Math.abs(z));
}
// csúcsonként: positions.setY(i, seabedHeight(x, z)); szín: sandNear → sandFar; computeVertexNormals(); MeshLambertMaterial({ vertexColors: true })
```

**Vízfelszín:** alulról látszó sík (`side: THREE.DoubleSide`), CPU-n hullámoztatva (kb. 8 000 csúcs, < 1 ms):

```js
update(elapsedSeconds, camera) {
  const positions = this.surface.geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const x = this.surfaceBase[i * 3];
    const z = this.surfaceBase[i * 3 + 2];
    const wave = Math.sin(x * 0.012 + elapsedSeconds * 1.3) * 0.6 + Math.sin(x * 0.027 - elapsedSeconds * 0.9 + z * 0.01) * 0.4;
    positions.setY(i, wave * ENV.waveAmplitude * (1 + smoothstep(0, 1500, -z) * 3));
  }
  positions.needsUpdate = true;
  // ...ég, lásd lent
}
```

**Ég:** egy messzi (`z = -skyDistance`), köd nélküli, színátmenetes sík. Az alsó szélét képkockánként úgy helyezzük el, hogy **pontosan a közeli vízfelszín vonalára vetüljön**. Így az ég csak a víz fölött látszik, a vízen át soha:

```js
const distance = camera.position.z + ENV.skyDistance;
const scale = distance / camera.position.z;           // ennyivel „nyomódik” a horizont felé
const skyBottom = camera.position.y + (this.surfaceWorldY - camera.position.y) * scale;
this.sky.position.set(camera.position.x, skyBottom + SKY_HEIGHT / 2, -ENV.skyDistance);
```

Az ég anyaga: `MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false })`, `renderOrder = -1`.

## 8.4 Mélységgel sötétedő víz és romló látás

A mélység: `depth = clamp((player.y - surfaceY) / (seabedY - surfaceY), 0, 1)`; a `PlayScene` adja át a `ThreeWorld.update`-nek.

```js
applyDepth(depth, focusX, focusY) {
  this.waterColor.copy(this.shallowColor).lerp(this.deepColor, depth); // scene.background is ez a Color
  this.scene3d.fog.color.copy(this.waterColor);                        // ⚠ a Fog konstruktor MÁSOLJA a színt
  this.scene3d.fog.far = this.scene3d.fog.near + THREE.MathUtils.lerp(ENV.fogFarShallow, ENV.fogFarDeep, depth);
  const light = 1 - ENV.lightDimming * depth;
  this.hemisphere.intensity = 2.1 * light;
  this.sun.intensity = 2.4 * light;
  // Sötétítés a macska körül (CSS), a macska képernyőpozíciója szerint:
  const style = this.shadeElement.style;
  style.opacity = String(depth * ENV.shadeMaxOpacity);
  style.setProperty("--focus-x", `${50 + ((focusX - this.camera.userData.gameX) / this.visibleWidth) * 100}%`);
  style.setProperty("--focus-y", `${50 + ((focusY - this.camera.userData.gameY) / VIEW.height) * 100}%`);
  style.setProperty("--clear-radius", `${THREE.MathUtils.lerp(70, 26, depth)}%`);
}
```

A köd `near` értéke a kamera távolsága, így a z = 0 síkon lévő játékobjektumok nincsenek ködösítve, csak a mögöttük lévők.

```html
<!-- game/index.html – a canvas után, a UI előtt -->
<div id="depth-shade" aria-hidden="true"></div>
```

```css
/* game/src/styles/canvas.css */
#depth-shade {
  position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: radial-gradient(circle at var(--focus-x, 50%) var(--focus-y, 50%),
    transparent var(--clear-radius, 70%), rgba(1, 10, 18, 0.96) calc(var(--clear-radius, 70%) + 45%));
}
```

## 8.5 A hajó lebeg és ringatózik

```js
// game/src/config/tuning.js
bob: { amplitude: 6, speed: 1.1, rollAmplitude: 0.03, rollSpeed: 0.8 },

// game/src/entities/Actors.js – BoatEntity
update() {
  const t = this.scene.state.elapsedSeconds;
  this.y = this.baseY + Math.sin(t * BOAT.bob.speed) * BOAT.bob.amplitude;      // lebegés (study: 0,05 m)
  this.rotation = Math.sin(t * BOAT.bob.rollSpeed) * BOAT.bob.rollAmplitude;   // ringás → syncVisual: rotation.z
}
```

A hajó pivotja a hajótest alja (`anchor: "bottom"`), az entitás `y`-ja a vízvonal alatt van `BOAT.draft` px-szel.

## Buktatók

- Ha a `scene3d.background`-ot és a ködöt külön `Color` objektum tárolja, mindkettőt frissíteni kell.
- A háttérsíkot (régi `ocean` mesh, z = −15) nem szabad visszatenni, mert eltakarná a mögötte lévő tengerfeneket és vízfelszínt.
- Új felületnél gondolj a ködre: ha mindig látszania kell (ég, HUD-szerű elem), `fog: false`.
