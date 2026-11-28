# 05 – Modellskála, mesh-összevonás és assetek

## 5.1 Méteres modellskála

**Probléma:** a játék minden GLB-t egyformán `20×`-osra nagyított. A nyers GLB-k mérete viszont nagyon eltér egymástól: a hajó 15 m, a macska 4,7 m, a szemét és a sün valódi méterben van (0,1–0,7 m). Emiatt a szemét és a sün 2–7 pixeles volt, a hajó óriási.

**Forrás:** a `study/all-assets/src/assets.js` minden modellhez megadja a célméretet méterben (`size: { axis, meters }`). A játék ugyanezt használja egy közös `PIXELS_PER_METER` (120) szorzóval; ezt a felhasználó választotta.

### A nyers méretek lemérése (Node script)

Ha új modell jön, így nézheted meg a GLB befoglaló dobozát és az előre néző tengelyét:

```js
// bounds.mjs – futtatás: node bounds.mjs ../assets/*.glb
import fs from "node:fs";
import * as THREE from "three"; // a game/node_modules-ból
for (const file of process.argv.slice(2)) {
  const buf = fs.readFileSync(file);
  const json = JSON.parse(buf.slice(20, 20 + buf.readUInt32LE(12)).toString());
  const box = new THREE.Box3();
  const visit = (index, parent) => {
    const node = json.nodes[index];
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(...(node.translation ?? [0, 0, 0])),
      new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
      new THREE.Vector3(...(node.scale ?? [1, 1, 1])),
    );
    const world = parent.clone().multiply(local);
    if (node.mesh !== undefined) for (const primitive of json.meshes[node.mesh].primitives) {
      const accessor = json.accessors[primitive.attributes.POSITION];
      box.union(new THREE.Box3(new THREE.Vector3(...accessor.min), new THREE.Vector3(...accessor.max)).applyMatrix4(world));
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const root of json.scenes[json.scene ?? 0].nodes) visit(root, new THREE.Matrix4());
  console.log(file, box.getSize(new THREE.Vector3()).toArray());
}
```

### Konfiguráció

```js
// game/src/config/tuning.js
export const PIXELS_PER_METER = 120;

// `forward`: a modell melyik tengelye mentén néz előre. Minden modellt úgy fordítunk, hogy +X felé
// nézzen, a „fel” oldala pedig +Y legyen. Alapértelmezés: "x".
export const MODEL_SPECS = Object.freeze({
  ship: { meters: 4.16, axis: "x", anchor: "bottom" },   // a hajótest alja a pivot
  cat: { meters: 1.1, axis: "longest", forward: "z", skinned: true, animation: true },
  shark: { meters: 2.6, axis: "longest", skinned: true, animation: true },
  urchin: { meters: 0.275, axis: "longest", animation: true },
  bag: { meters: 0.165, axis: "longest" },
  bottle: { meters: 0.275, axis: "longest" },
  can: { meters: 0.165, axis: "longest" },
  net: { meters: 0.726, axis: "longest" },
  phone: { meters: 0.165, axis: "longest", rotationX: -Math.PI / 2 }, // laposan exportált → felállítjuk
  laptop: { meters: 0.363, axis: "longest" },
  harpoon: { meters: 0.363, axis: "longest" },
  harpoonSpear: { meters: 0.341, axis: "longest" },
  seabedRock: { meters: 1.21, axis: "longest" },
  coralReef: { meters: 2.2, axis: "longest" },
});
```

Az előre néző tengelyt a rig csontjaiból vagy a modell alakjából lehet kiolvasni. A macska feje a `+Z` irányba néz (a `Body` csont Y tengelye a világ `+Z`-be mutat), a cápáé `+X`, a szigonyé `+X`.

### Normalizálás (egyszer modellenként, cache-elve)

```js
// game/src/world/ThreeWorld.js
normalization(key, oriented) {
  if (this.normalizations.has(key)) return this.normalizations.get(key);
  const spec = MODEL_SPECS[key];
  oriented.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(oriented); // skinned mesh-nél is jó (csontokkal számol)
  const size = bounds.getSize(new THREE.Vector3());
  const measured = spec.axis === "longest" ? Math.max(size.x, size.y, size.z) : size[spec.axis];
  const scale = measured > 0 ? (spec.meters * PIXELS_PER_METER) / measured : 1;
  const center = bounds.getCenter(new THREE.Vector3());
  const anchorY = spec.anchor === "bottom" ? bounds.min.y : center.y;
  const result = { scale, offset: new THREE.Vector3(-center.x, -anchorY, -center.z).multiplyScalar(scale) };
  this.normalizations.set(key, result);
  return result;
}

makeModel(key, { scale = 1 } = {}) {
  const spec = MODEL_SPECS[key];
  const source = spec ? this.modelSource(key, spec) : null;
  if (!source) return null;                         // → a hívó helyettesítő dobozt rajzol
  const model = spec.skinned ? cloneSkinned(source) : source.clone(true);
  model.traverse((child) => {
    if (child.isMesh) child.material = Array.isArray(child.material) ? child.material.map((m) => m.clone()) : child.material.clone();
  });
  const oriented = new THREE.Group();                // 1. szint: alap-orientáció, skála, középre igazítás
  oriented.add(model);
  if (spec.forward === "z") oriented.rotation.y = Math.PI / 2; // +Z → +X
  if (spec.rotationX) oriented.rotation.x = spec.rotationX;
  const { scale: baseScale, offset } = this.normalization(key, oriented);
  oriented.scale.setScalar(baseScale * scale);
  oriented.position.copy(offset).multiplyScalar(scale);
  const pivot = new THREE.Group();                   // 2. szint: ezt mozgatja és forgatja a játék
  pivot.add(oriented);
  pivot.userData.model = model;                      // AnimationMixer gyökere
  pivot.userData.modelKey = key;
  return pivot;
}
```

**Miért két szint?** A `pivot` egységnyi skálájú, +X felé néző keret. A játéklogika (`SwimOrientation`, `rotation.z`, dekoráció `rotation.y`) csak a pivotot forgatja, a modell egyedi korrekciói a belső `oriented` csoportban maradnak.

### A hitboxok és sebességek átskálázása

A modellek 120 px/m-en a korábbiakhoz képest kb. 1,4-szer nagyobbak, ezért a játékmenetet is ehhez igazítottuk (spec: `enemy.md`):

| Érték | Régi | Új |
|---|---:|---:|
| macska hitbox `rx/ry` | 34/22 | 46/26 |
| cápa hitbox `rx/ry` | 56/27 | 115/30 |
| cápa észlelés / elengedés | 220 / 320 | 310 / 450 |
| macska sebesség | 220 | 300 |
| cápa járőr / üldözés | 72 / 118 | 100 / 165 |
| lövedék sebesség / hatótáv | 560 / 620 | 780 / 870 |

## 5.2 Statikus modellek összevonása anyagonként

> **Frissítés:** a textúra nélküli modellek (hajó, dekoráció, szemét) mostantól egyetlen mesh-be vannak sütve, csúcsszínekkel; az anyagonkénti összevonás csak tartalék. Lásd [17](17-dense-decorations-and-baked-models.md).

**Probléma:** a hajó kb. 500 külön mesh-ből áll, ezért képkockánként kb. 1 400 rajzolási hívás volt, és egy render kb. 38 ms-ig tartott (Intel Iris Xe).

**Megoldás:** a nem animált, nem rigelt modelleket első használatkor anyagonként egyetlen geometriává vonjuk össze. Eredmény: kb. 340 rajzolási hívás, kb. 13 ms.

```js
// game/src/world/ThreeWorld.js
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

function mergeStaticModel(source) {
  source.updateMatrixWorld(true);
  const groups = new Map();
  source.traverse((child) => {
    if (!child.isMesh || Array.isArray(child.material)) return;
    let geometry = child.geometry.clone().applyMatrix4(child.matrixWorld); // a node-transzformot beleégetjük
    if (geometry.index) geometry = geometry.toNonIndexed();                // indexelt és nem indexelt nem keverhető
    const key = `${child.material.uuid}|${Object.keys(geometry.attributes).sort().join(",")}`;
    if (!groups.has(key)) groups.set(key, { material: child.material, geometries: [] });
    groups.get(key).geometries.push(geometry);
  });
  const merged = new THREE.Group();
  for (const { material, geometries } of groups.values()) {
    const geometry = mergeGeometries(geometries, false);
    for (const part of geometries) part.dispose();
    if (geometry) merged.add(new THREE.Mesh(geometry, material));
  }
  return merged;
}

modelSource(key, spec) {
  if (this.sources.has(key)) return this.sources.get(key);
  const scene = this.models[key]?.scene ?? null;
  const source = scene && !spec.skinned && !spec.animation ? mergeStaticModel(scene) : scene;
  this.sources.set(key, source);
  return source;
}
```

A `ThreeWorld.destroy()` felszabadítja az összevont geometriákat (az eredeti glTF-et nem, mert az a futamok között közös):

```js
for (const [key, source] of this.sources) {
  if (source && source !== this.models[key]?.scene) source.traverse((child) => child.geometry?.dispose());
}
```

**Mérés a dev konzolból:**

```js
const w = window.__oceanCatGame.scene.getScene("Play").worldView;
const t = performance.now(); w.renderer.render(w.scene3d, w.camera);
console.log(performance.now() - t, w.renderer.info.render.calls);
```

**Buktató:** animált modellt (`animation: true`) nem szabad összevonni, mert az AnimationMixer node-nevek alapján animál.

## 5.3 Assetek

- **Rigelt macska:** a production korábban a `study/cat-anim/cat-swim-rigged.glb`-t töltötte. Most a másolata az `assets/cat-swim-rigged.glb`. Ha a riget újraépíted a studyban, másold át újra:
  ```sh
  cp study/cat-anim/cat-swim-rigged.glb assets/cat-swim-rigged.glb
  ```
- **Zacskó és telefon:** a GLB-k léteztek, a kód mégis dobozt rajzolt. Most be vannak kötve (`game/src/assets.js`: `bag`, `phone`).
- **Betöltési hibák:** a `PreloadScene` konzolra írja a hibát, a főmenü pedig kiírja a hiányzó modelleket:
  ```js
  for (const failure of loaded.failures) console.warn(`Model failed to load, using a placeholder box: ${failure.key}`, failure.error);
  app.loadFailures = loaded.failures.map((failure) => failure.key);
  ```
- **Helyettesítő doboz:** minden entitás `attachModelOrBox(entity, key, fallbackSize, fallbackColor)`-t hív, így egy hiányzó modell nem állítja meg a játékot.
