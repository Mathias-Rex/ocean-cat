# 19 – Dekoráció: talajon állás, jól elkülönülő síkok, nagyobb méretskála

Három, a dekorációt érintő kérés egy lépésben. Előzmény: [09](09-seabed-decoration-layers.md), [17](17-dense-decorations-and-baked-models.md).

---

## 19.1 „Csak a sziklák teteje látszik”

**Ok:** a dekorációk a befoglaló dobozuk **közepével** ültek a `WORLD.seabedY` szinten, így az alsó felük a tengerfenék alá került. A hátsó síkokban a talaj ráadásul nem sík: a dűnék (`seabedHeight`) a játéksíktól távolodva egyre magasabbak, és még többet eltakartak.

**Megoldás két lépésben:**

1. A dekorációs modellek pivotja a doboz **alja** lett (`anchor: "bottom"`, ugyanúgy, mint a hajónál):

```js
// game/src/config/tuning.js – MODEL_SPECS
seabedRock: { meters: 1.21, axis: "longest", anchor: "bottom" },
coralReef: { meters: 2.2, axis: "longest", anchor: "bottom" },
seabedStones: { meters: 0.495, axis: "longest", anchor: "bottom" },
seabedCliff: { meters: 2.2, axis: "longest", anchor: "bottom" },
```

2. Minden dekoráció a saját síkjában a dűne magasságán áll. A dűnefüggvényt ehhez exportáltuk:

```js
// game/src/world/OceanEnvironment.js
export function seabedHeight(x, z) { /* ...változatlan; Three.js x és z, a visszatérési érték felfelé pozitív */ }

// game/src/entities/Actors.js – SeabedDecorationEntity konstruktor
const groundY = WORLD.seabedY - seabedHeight(x - WORLD.width / 2, renderZ); // játéksík: y lefelé nő → kivonás
super(scene, `seabed-decoration-${kind}`, x, groundY + DECORATION.seabedOffsetY, { renderZ, ... });
```

```js
// tuning.js – DECORATION
seabedOffsetY: 8, // az alja kicsit a homokba süllyed, hogy a dűne lejtőjén ne látsszon rés
```

Mivel a pivot most az alj, a takarás-vizsgálatnál ([09](09-seabed-decoration-layers.md)) a vizuál közepe fél magassággal feljebb van:

```js
// prepareCoverFade()
this.centerOffsetY = -this.halfHeight;
// coversAny()
const screenY = scene.cameraY + (this.y + this.centerOffsetY - scene.cameraY) * p;
```

---

## 19.2 Két-két sík, amelyek látszanak is

**Félreértés oka:** két elülső és két hátsó sík már korábban is volt (z = ±110 és ±220), de 110 egység távolság a keskeny látószögű kamerával ([08](08-ocean-environment-camera-depth.md)) alig tolja el a sorokat a képernyőn. Ezért egyetlen sornak látszottak.

**Megoldás:** nagyobb síktávolság, és a tengerfenék előre is messzebbre nyúlik, hogy az elülső síkok alatt is legyen talaj.

```js
// tuning.js
export const DECORATION = Object.freeze({
  layersPerSide: 2,     // 2 sík előtte (z = +170, +340), 2 mögötte (z = -170, -340)
  layerSpacing: 170,    // korábban 110
  // ...
});
export const ENVIRONMENT = Object.freeze({
  seabedFrontExtent: 560, // korábban 320; a +340-es sík elemei is a talajon álljanak
  // ...
});
```

Egy sík képernyőn látszó eltolását a perspektíva adja: a z mélységű pont a kamera középpontjától `p = D / (D − z)`-szeres távolságra vetül (`D = 1400`). Elöl (z = +340) `p ≈ 1,32`, hátul (z = −340) `p ≈ 0,80`: az elülső sorok lejjebb és nagyobbnak, a hátsók feljebb és kisebbnek látszanak.

Ha három-három sík kell: `layersPerSide: 3`. Ilyenkor a `seabedFrontExtent` legyen legalább `3 × layerSpacing + 50`.

---

## 19.3 Kétszeres maximális méret, korlátokkal

**Kérés:** a maximum a korábbi duplája (150% → 300%), a minimum marad (75%).

**Korlátok (és miért):**
- **Elülső síkok: legfeljebb 180%.** A kamerához közelebb vannak (1,1–1,3× nagyítás), és a játéksík elé kerülnek. 300%-on szinte a teljes képet eltakarták volna.
- **Sziklafal: legfeljebb 150%.** Már 100%-on is 2,2 m-es torony; 300%-on kb. 800 px magas lenne, magasabb, mint a teljes vízoszlop.
- **A kisebbek gyakoribbak:** `scale = min + (max − min) · random^2`. A nagy darabok így alkalmiak, és a sor sűrű marad.

```js
// tuning.js – DECORATION
kinds: [
  { kind: "seabedStones", weight: 4 },
  { kind: "seabedRock", weight: 3 },
  { kind: "coralReef", weight: 2 },
  { kind: "seabedCliff", weight: 1, backOnly: true, maxScalePercent: 150 },
],
minScalePercent: 75,
maxScalePercent: 300,
frontMaxScalePercent: 180,
scaleBias: 2,
footprintFactor: 0.75, // a szomszédok széle összeérhet, a középpontjuk jól elkülönül
rowGap: 4,
maxRowGap: 30,
```

```js
// game/src/world/decorationLayout.js
export function maxScalePercent(kind, inFront) {
  const entry = DECORATION.kinds.find((item) => item.kind === kind);
  const limits = [DECORATION.maxScalePercent, entry?.maxScalePercent ?? Infinity];
  if (inFront) limits.push(DECORATION.frontMaxScalePercent);
  return Math.min(...limits);
}

// pickFittingItem()
const maxPercent = maxScalePercent(kind, inFront);
const scalePercent =
  DECORATION.minScalePercent + random() ** DECORATION.scaleBias * (maxPercent - DECORATION.minScalePercent);
```

**Eredmény:** egy futamban kb. 90–95 dekoráció (síkonként 19–29); korábban kb. 55, eredetileg 16.

**Teljesítmény:** GPU-szinkronnal (`gl.finish()`) mérve a 93 dekoráció kb. 1 ms-ot ad a renderhez, mert minden példány egyetlen sütött mesh ([17](17-dense-decorations-and-baked-models.md)). Mérésnél az első néhány képkockát hagyd ki, mert akkor fordulnak a shaderek, és az értékek többszörösre ugranak.

```js
const w = window.__oceanCatGame.scene.getScene("Play").worldView;
const gl = w.renderer.getContext();
w.renderer.render(w.scene3d, w.camera);           // bemelegítés
const t = performance.now();
for (let i = 0; i < 6; i++) w.renderer.render(w.scene3d, w.camera);
gl.finish();
console.log((performance.now() - t) / 6);
```

## Ellenőrzés

- `npm test` → `tests/layout-and-orientation.test.js`: négy sík (±170, ±340), sűrű és átfedésmentes sorok, a skála soha nem lépi túl a síkra és fajtára vonatkozó korlátot.
- Böngészőben a mélyben: a sziklák és a korallok teljes magasságukban a talajon állnak; az elülső két sor a kép alján, a hátsó kettő feljebb, kisebben látszik.

## Érintett fájlok

`game/src/config/tuning.js`, `game/src/world/decorationLayout.js`, `game/src/world/OceanEnvironment.js`, `game/src/entities/Actors.js`, `game/tests/layout-and-orientation.test.js`, `spec/environment.md`.
