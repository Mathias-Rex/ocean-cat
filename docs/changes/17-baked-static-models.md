# 17 – Statikus modellek egyetlen mesh-be sütve (teljesítmény)

## Probléma

A sűrű tengerfenéki dekorációval ([09](09-seabed-decoration-layers.md)) a rajzolási hívások száma kb. 550-re, a render a mélyben kb. 29 ms-re nőtt (Intel Iris Xe). Az anyagonkénti összevonás ([05](05-model-scale-and-assets.md)) példányonként még mindig 4–12 hívást jelentett, a korall például 12 anyaggal érkezik.

## Megfigyelés

A dekorációk, a hajó és a szemétmodellek anyagai mind egyszerű, textúra nélküli, nem átlátszó `MeshStandardMaterial`-ok; csak a színükben (és kissé a roughness/metalness értékükben) különböznek.

## Megoldás

Az ilyen modelleknél az anyag színét csúcsszínbe (vertex color) sütjük, és az egész modellt **egyetlen** geometriává és **egyetlen** anyaggá vonjuk össze (`vertexColors: true`, átlagolt roughness és metalness). Egy példány így egyetlen rajzolási hívás. A `makeModel` továbbra is példányonként klónozza az anyagot, ezért a takaró sorok halványítása és a hátsó sorok sötétítése példányonként működik.

```js
// game/src/world/ThreeWorld.js
function isBakeable(material) {
  return (
    material?.isMeshStandardMaterial &&
    !material.map && !material.normalMap && !material.roughnessMap && !material.metalnessMap &&
    !material.emissiveMap && !material.alphaMap && !material.transparent && !material.vertexColors
  );
}

function bakeToSingleMesh(meshes) {
  const geometries = [];
  let roughness = 0;
  let metalness = 0;
  let doubleSided = false;
  for (const mesh of meshes) {
    let geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    if (geometry.index) geometry = geometry.toNonIndexed();
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    // A mergeGeometries azonos attribútumkészletet vár; textúra nélkül csak a pozíció és a normál kell.
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== "position" && name !== "normal") geometry.deleteAttribute(name);
    }
    const { r, g, b } = mesh.material.color; // lineáris szín, ugyanúgy, ahogy a vertex color is olvasódik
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
  material.userData.baked = true; // a ThreeWorld.destroy() felszabadítja
  return new THREE.Mesh(geometry, material);
}

function mergeStaticModel(source) {
  source.updateMatrixWorld(true);
  const meshes = [];
  source.traverse((child) => {
    if (child.isMesh && !Array.isArray(child.material)) meshes.push(child);
  });
  const merged = new THREE.Group();
  if (meshes.length && meshes.every((mesh) => isBakeable(mesh.material))) {
    const baked = bakeToSingleMesh(meshes);
    if (baked) {
      merged.add(baked);
      return merged;
    }
  }
  // Tartalék: anyagonkénti összevonás (05), pl. textúrás vagy átlátszó anyag esetén.
  return merged;
}
```

```js
// ThreeWorld.destroy() – a sütött geometria és anyag futamonként keletkezik, ezért fel kell szabadítani
for (const [key, source] of this.sources) {
  if (source && source !== this.models[key]?.scene) {
    source.traverse((child) => {
      child.geometry?.dispose();
      if (child.material?.userData.baked) child.material.dispose();
    });
  }
}
```

## Eredmény (Intel Iris Xe, 1921×1026)

| Nézet | Anyagonkénti összevonással | Sütve |
|---|---:|---:|
| mély víz, kb. 55 dekoráció | 29,2 ms / 550 hívás | 7,8 ms / 301 hívás |
| felszín közelében | 13 ms / 337 hívás | 11 ms / 308 hívás |

A mostani kb. 95 dekoráció GPU-szinkronnal mérve kb. 1 ms-ot ad a renderhez. A maradék hívások nagy része a rigelt macskából (106 mesh) és a cápákból jön; ezek nem süthetők, mert animáltak ([15](15-remaining-work.md), R5.2).

## Mérés

```js
const w = window.__oceanCatGame.scene.getScene("Play").worldView;
const gl = w.renderer.getContext();
for (let i = 0; i < 5; i++) w.renderer.render(w.scene3d, w.camera); // bemelegítés (shader-fordítás)
const t = performance.now();
for (let i = 0; i < 6; i++) w.renderer.render(w.scene3d, w.camera);
gl.finish();
console.log((performance.now() - t) / 6, w.renderer.info.render.calls);
```

## Buktatók

- Textúrás vagy átlátszó modellre a sütés nem alkalmazható: ilyenkor az `isBakeable` hamis, és az anyagonkénti összevonás fut. Ha egy modell később textúrát kap, ez automatikusan így történik.
- Animált modellt (`animation: true`) vagy rigelt modellt (`skinned: true`) nem szabad összevonni, mert az AnimationMixer node-nevek alapján animál.
