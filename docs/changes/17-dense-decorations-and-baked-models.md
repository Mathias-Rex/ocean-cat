# 17 – Sűrű tengerfenéki dekoráció és egymeshes (sütött) statikus modellek

> **Frissítés:** a sűrűség, a síktávolság, a méretskála és a talajra ültetés tovább változott, lásd [19](19-decoration-grounding-layers-scale.md). Az itt szereplő számok (`rowGap: 10`, `maxRowGap: 55`, kb. 55 elem) a köztes állapotot mutatják.

## Cél

Az aljzaton sokkal több dekoráció legyen. A korábbi elrendezés ([09](09-seabed-decoration-layers.md)) soronként 4 elemet tett le rögzített sávokba (összesen 16), nagy hézagokkal.

## 1. Két új dekorációs modell

Az `assets/seabed-stones.glb` (kavicsok) és az `assets/seabed-cliff.glb` (sziklafal) létezett, de a játék nem használta. A méretük az all-assets studyból jön.

```js
// game/src/config/tuning.js – MODEL_SPECS
seabedStones: { meters: 0.495, axis: "longest" },
seabedCliff: { meters: 2.2, axis: "longest" },

// game/src/assets.js
import seabedStonesUrl from "../../assets/seabed-stones.glb?url";
import seabedCliffUrl from "../../assets/seabed-cliff.glb?url";
// MODEL_URLS: seabedStones: seabedStonesUrl, seabedCliff: seabedCliffUrl,
```

A helyettesítő doboz (ha a modell nem töltődik be) mostantól a modell méteres méretéből számol, nem fix pixelből:

```js
// SeabedDecorationEntity
const size = MODEL_SPECS[kind].meters * PIXELS_PER_METER * scale;
const color = DECORATION_FALLBACK_COLORS[kind] ?? 0x716d62;
scene.worldView.attachModelOrBox(this, kind, [size, size * 0.6, size * 0.7], color, { scale });
```

## 2. Súlyozott fajtaválasztás

```js
// tuning.js – DECORATION
kinds: [
  { kind: "seabedStones", weight: 4 },
  { kind: "seabedRock", weight: 3 },
  { kind: "coralReef", weight: 2 },
  { kind: "seabedCliff", weight: 1, backOnly: true },   // a magas sziklafal csak hátul, ne takarjon
],
rowGap: 10,      // minimális hézag két szomszéd lábnyoma között (px)
maxRowGap: 55,   // maximális hézag
// az itemsPerLayer megszűnt: a sor annyi elemet kap, amennyi elfér
```

```js
// game/src/world/decorationLayout.js
export function pickKind(random, inFront) {
  const allowed = DECORATION.kinds.filter((entry) => !(inFront && entry.backOnly));
  const total = allowed.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = random() * total;
  for (const entry of allowed) {
    roll -= entry.weight;
    if (roll < 0) return entry.kind;
  }
  return allowed[allowed.length - 1].kind;
}
```

## 3. Balról jobbra pakolás a sávok helyett

Minden szabad szakaszban (a hajótól balra és jobbra) egy kurzor halad: a következő elem a kurzortól a saját fél lábnyomával beljebb kerül, utána a kurzor az elem jobb széle plusz egy véletlen hézag. Átfedés így sem lehet, de a sor annyira sűrű, amennyire a hézagok engedik. A szakasz végén egy nagy elem nem fér el, ezért néhányszor újrapróbálkozunk; ilyenkor jellemzően egy kisebb elem (kavics) tölti ki a sor végét.

```js
const FIT_ATTEMPTS = 6;

function pickFittingItem(random, inFront, space) {
  for (let attempt = 0; attempt < FIT_ATTEMPTS; attempt += 1) {
    const kind = pickKind(random, inFront);
    const scalePercent = DECORATION.minScalePercent + random() * (DECORATION.maxScalePercent - DECORATION.minScalePercent);
    const scale = scalePercent / 100;
    const halfWidth = footprintHalfWidth(kind, scale);
    if (halfWidth * 2 <= space) return { kind, scale, halfWidth };
  }
  return null;
}

export function layoutDecorations({ boatX, random = Math.random }) {
  const placements = [];
  const gapRange = DECORATION.maxRowGap - DECORATION.rowGap;
  for (const side of [-1, 1]) {
    for (let level = 1; level <= DECORATION.layersPerSide; level += 1) {
      const renderZ = side * level * DECORATION.layerSpacing;
      for (const segment of freeSegments(boatX)) {
        let cursor = segment.start + random() * DECORATION.maxRowGap; // a síkok sorai ne essenek egybe
        for (;;) {
          const item = pickFittingItem(random, renderZ > 0, segment.end - cursor);
          if (!item) break;
          const x = cursor + item.halfWidth;
          placements.push({ kind: item.kind, x, renderZ, scale: item.scale, rotationY: random() * Math.PI * 2 });
          cursor = x + item.halfWidth + DECORATION.rowGap + random() * gapRange;
        }
      }
    }
  }
  return placements;
}
```

**Eredmény:** egy futamban kb. 55 dekoráció (síkonként 12–17) a korábbi 16 helyett.

## 4. Teljesítmény: minden statikus modell egyetlen mesh

**Probléma:** 55 dekorációval a render a mélyben kb. 29 ms-re nőtt (Intel Iris Xe), kb. 550 rajzolási hívással. A dekorációk anyagonként összevont modelljei példányonként 4–12 hívást jelentettek (a korall 12 anyaggal).

**Megfigyelés:** a dekorációk, a hajó és a szemétmodellek anyagai mind egyszerű, textúra nélküli, nem átlátszó `MeshStandardMaterial`-ok; csak a színük különbözik.

**Megoldás:** az ilyen modelleknél az anyag színét csúcsszínbe (vertex color) sütjük, és az egész modellt **egyetlen** geometriává és **egyetlen** anyaggá vonjuk össze (`vertexColors: true`, átlagolt roughness és metalness). Egy példány így egyetlen rajzolási hívás, és a takaró sorok halványítása ([09](09-seabed-decoration-layers.md)) példányonként ugyanúgy működik, mert a `makeModel` továbbra is klónozza az anyagot.

```js
// game/src/world/ThreeWorld.js
function isBakeable(material) {
  return material?.isMeshStandardMaterial && !material.map && !material.normalMap && !material.roughnessMap &&
    !material.metalnessMap && !material.emissiveMap && !material.alphaMap && !material.transparent && !material.vertexColors;
}

function bakeToSingleMesh(meshes) {
  const geometries = [];
  let roughness = 0, metalness = 0, doubleSided = false;
  for (const mesh of meshes) {
    let geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    if (geometry.index) geometry = geometry.toNonIndexed();
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    for (const name of Object.keys(geometry.attributes)) {          // azonos attribútumkészlet kell a mergehez
      if (name !== "position" && name !== "normal") geometry.deleteAttribute(name);
    }
    const { r, g, b } = mesh.material.color;                         // lineáris szín, mint a vertex color
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometries.push(geometry);
    roughness += mesh.material.roughness;
    metalness += mesh.material.metalness;
    doubleSided ||= mesh.material.side === THREE.DoubleSide;
  }
  const geometry = mergeGeometries(geometries, false);
  for (const part of geometries) part.dispose();
  if (!geometry) return null;
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: roughness / meshes.length,
    metalness: metalness / meshes.length,
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  material.userData.baked = true;      // a ThreeWorld.destroy() ezt felszabadítja
  return new THREE.Mesh(geometry, material);
}

function mergeStaticModel(source) {
  source.updateMatrixWorld(true);
  const meshes = [];
  source.traverse((child) => { if (child.isMesh && !Array.isArray(child.material)) meshes.push(child); });
  const merged = new THREE.Group();
  if (meshes.length && meshes.every((mesh) => isBakeable(mesh.material))) {
    const baked = bakeToSingleMesh(meshes);
    if (baked) { merged.add(baked); return merged; }
  }
  // ...különben a korábbi, anyagonkénti összevonás (lásd 05)
  return merged;
}
```

**Eredmény (Intel Iris Xe, 1921×1026):**

| Nézet | Előtte (16 dekor) | 55 dekor, sütés nélkül | 55 dekor, sütve |
|---|---:|---:|---:|
| mély víz | kb. 20 ms | 29,2 ms / 550 hívás | **7,8 ms / 301 hívás** |
| felszín közelében | 13 ms / 337 hívás | – | **11 ms / 308 hívás** |

A maradék hívások nagy része a rigelt macskából (106 mesh) és a cápákból jön; ezek nem süthetők, mert animáltak ([15](15-remaining-work.md), R5.2).

**Buktató:** textúrás vagy átlátszó anyagú modellre a sütés nem alkalmazható (az `isBakeable` ilyenkor hamis, és a régi, anyagonkénti összevonás fut). Ha egy új modell textúrát kap, ez automatikusan így történik.

## Ellenőrzés

- `npm test` → `tests/layout-and-orientation.test.js`: soronként legalább 10 elem, nincs átfedés (a `rowGap`-pel együtt), minden elem a szabad szakaszokon belül van, sziklafal nincs az elülső síkokon, a súlyozott választás minden fajtát előállít.
- Mérés a dev konzolból:

```js
const s = window.__oceanCatGame.scene.getScene("Play");
const decor = [...s.worldObjects.objects].filter((o) => o.collisionGroup === "decoration");
console.log(decor.length);                                  // kb. 55
const w = s.worldView; const t = performance.now();
for (let i = 0; i < 8; i++) w.renderer.render(w.scene3d, w.camera);
console.log((performance.now() - t) / 8, w.renderer.info.render.calls);
```
