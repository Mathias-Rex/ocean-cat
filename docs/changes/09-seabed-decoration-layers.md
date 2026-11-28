# 09 – Tengerfenéki dekoráció: síkok, sűrű elhelyezés, méret, talajra ültetés, sötétítés, halványítás

## Követelmény (spec/environment.md, spec/game.md)

- A játéksíkban (z = 0) nincs dekoráció. **Két** sík van a játéksík előtt (takaró sorok) és **három** mögötte (takart sorok), egymástól egyenlő, a képernyőn is jól elkülönülő Z-távolságra.
- A sorok sűrűek. Kavicsok, sziklák, korallzátonyok és (csak a hátsó síkokon) sziklafalak váltakoznak, súlyozott véletlennel.
- Egy soron belül az elemek nem fedhetik át egymást, és nem kerülhetnek közel azonos pozícióra.
- A hajó környéke szabad.
- Méret: 75–300%, a kisebbek gyakoribbak. Az elülső síkokon legfeljebb 180%, a sziklafal legfeljebb 150%, a leghátsó síkon a minimum is a duplája (150%).
- Az elemek az aljukkal a tengerfenéken állnak, a távolabbi síkokban a dűnéken.
- A második és harmadik hátsó sík modelljei sötétebben jelennek meg.
- A takaró sorok nem takarhatják el a macskát, az ellenségeket és a szemetet: ilyenkor áttetszővé halványulnak.

## Modellek

```js
// game/src/config/tuning.js – MODEL_SPECS (méret az all-assets studyból; a pivot a modell alja)
seabedRock: { meters: 1.21, axis: "longest", anchor: "bottom" },
coralReef: { meters: 2.2, axis: "longest", anchor: "bottom" },
seabedStones: { meters: 0.495, axis: "longest", anchor: "bottom" },
seabedCliff: { meters: 2.2, axis: "longest", anchor: "bottom" },

// game/src/assets.js – MODEL_URLS
seabedRock: seabedRockUrl,       // assets/seabed-rock.glb
coralReef: coralReefUrl,         // assets/coral-reef.glb
seabedStones: seabedStonesUrl,   // assets/seabed-stones.glb
seabedCliff: seabedCliffUrl,     // assets/seabed-cliff.glb
```

A modellek egyetlen mesh-be vannak sütve, így egy példány egyetlen rajzolási hívás ([17](17-baked-static-models.md)).

## Konfiguráció

```js
// game/src/config/tuning.js
export const DECORATION = Object.freeze({
  kinds: [
    { kind: "seabedStones", weight: 4 },
    { kind: "seabedRock", weight: 3 },
    { kind: "coralReef", weight: 2 },
    // 2,2 m-es torony: 150% fölött kinőné a vízoszlopot; a takaró síkokra nem kerül
    { kind: "seabedCliff", weight: 1, backOnly: true, maxScalePercent: 150 },
  ],
  frontLayers: 2,                         // z = +170, +340
  backLayers: 3,                          // z = -170, -340, -510
  layerMinScalePercent: { "-3": 150 },    // a leghátsó síkon csak nagy darabok
  layerShade: { "-2": 0.78, "-3": 0.6 },  // színszorzó: a 2. és 3. hátsó sík sötétebb
  layerSpacing: 170,
  horizontalPadding: 90,
  boatClearance: 320,                     // ±320 px a hajó x-étől szabad
  rowGap: 4,                              // hézag két szomszéd lábnyoma között: [rowGap, maxRowGap]
  maxRowGap: 30,
  footprintFactor: 0.75,                  // a méret ekkora része a „lábnyom”; < 1: a szélek összeérhetnek
  seabedOffsetY: 8,                       // az alj kicsit a homokba süllyed (nincs rés a lejtőn)
  minScalePercent: 75,
  maxScalePercent: 300,
  frontMaxScalePercent: 180,
  scaleBias: 2,                           // scale = min + (max - min) · random^2 → a kicsik gyakoribbak
  coverOpacity: 0.3,
  coverFadeRate: 4,
});

export const ENVIRONMENT = Object.freeze({
  seabedFrontExtent: 560, // a tengerfenék a +340-es sík elé is kinyúlik
  // ...
});
```

**Miért 170 a síktávolság?** A keskeny látószögű kamerán ([08](08-ocean-environment-camera-depth.md)) egy z mélységű pont a képközéptől `p = D / (D − z)`-szeres távolságra vetül (`D = 1400`). 110-es távolságnál a síkok szinte egybeestek, és egyetlen sornak látszottak. 170-nél elöl `p ≈ 1,14 / 1,32`, hátul `0,89 / 0,80 / 0,73`, így a sorok láthatóan elkülönülnek. Ha további síkot adsz hozzá, a `seabedFrontExtent` legyen legalább `frontLayers × layerSpacing + 50`.

## Elhelyezés (tiszta függvények, tesztelhetők)

Fájl: `game/src/world/decorationLayout.js`.

```js
/** Minden sík (előbb a hátsók) a z-jével és a minimális méretével; z = 0 sosincs. */
export function decorationPlanes() {
  const planes = [];
  const add = (level) =>
    planes.push({
      level,
      renderZ: level * DECORATION.layerSpacing,
      minPercent: DECORATION.layerMinScalePercent[level] ?? DECORATION.minScalePercent,
      shade: DECORATION.layerShade[level] ?? 1,
    });
  for (let level = 1; level <= DECORATION.backLayers; level += 1) add(-level);
  for (let level = 1; level <= DECORATION.frontLayers; level += 1) add(level);
  return planes;
}

/** A hajótól balra és jobbra eső szabad szakaszok. */
export function freeSegments(boatX) {
  const left = { start: DECORATION.horizontalPadding, end: boatX - DECORATION.boatClearance };
  const right = { start: boatX + DECORATION.boatClearance, end: WORLD.width - DECORATION.horizontalPadding };
  return [left, right].filter((segment) => segment.end - segment.start > 0);
}

export function footprintHalfWidth(kind, scale) {
  return (MODEL_SPECS[kind].meters * PIXELS_PER_METER * scale * DECORATION.footprintFactor) / 2;
}

/** Méretplafon: a globális maximum, az elülső síkokra és fajtánként korlátozva. */
export function maxScalePercent(kind, inFront) {
  const entry = DECORATION.kinds.find((item) => item.kind === kind);
  const limits = [DECORATION.maxScalePercent, entry?.maxScalePercent ?? Infinity];
  if (inFront) limits.push(DECORATION.frontMaxScalePercent);
  return Math.min(...limits);
}

/** Súlyozott fajtaválasztás; a backOnly fajták az elülső síkokra nem kerülnek. */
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

const FIT_ATTEMPTS = 6;

/** Egy elférő elem; a szakasz végén néhányszor újrapróbál, így egy kisebb darab tölti ki a sor végét. */
function pickFittingItem(random, inFront, space, minPercent = DECORATION.minScalePercent) {
  for (let attempt = 0; attempt < FIT_ATTEMPTS; attempt += 1) {
    const kind = pickKind(random, inFront);
    const maxPercent = Math.max(minPercent, maxScalePercent(kind, inFront)); // a sziklafal a plafonján
    const scalePercent = minPercent + random() ** DECORATION.scaleBias * (maxPercent - minPercent);
    const scale = scalePercent / 100;
    const halfWidth = footprintHalfWidth(kind, scale);
    if (halfWidth * 2 <= space) return { kind, scale, halfWidth };
  }
  return null;
}

/**
 * Minden sík minden szabad szakaszában balról jobbra pakol: a következő elem az előző lábnyoma után,
 * egy véletlen [rowGap, maxRowGap] hézaggal kerül le. Szomszédok így sosem fedik át egymást.
 */
export function layoutDecorations({ boatX, random = Math.random }) {
  const placements = [];
  const gapRange = DECORATION.maxRowGap - DECORATION.rowGap;
  for (const { renderZ, minPercent, shade } of decorationPlanes()) {
    for (const segment of freeSegments(boatX)) {
      let cursor = segment.start + random() * DECORATION.maxRowGap; // a síkok sorai ne essenek egybe
      for (;;) {
        const item = pickFittingItem(random, renderZ > 0, segment.end - cursor, minPercent);
        if (!item) break;
        const x = cursor + item.halfWidth;
        placements.push({ kind: item.kind, x, renderZ, scale: item.scale, rotationY: random() * Math.PI * 2, shade });
        cursor = x + item.halfWidth + DECORATION.rowGap + random() * gapRange;
      }
    }
  }
  return placements;
}
```

Az entitásokat a közös díszletépítő hozza létre, amelyet a főmenü és a játék is használ ([23](23-menu-live-ocean.md)):

```js
// game/src/scenes/oceanStage.js – buildOceanStage(scene, models)
for (const p of layoutDecorations({ boatX: BOAT.x })) {
  new SeabedDecorationEntity(scene, p.kind, p.x, p.renderZ, p.scale, p.rotationY, p.shade);
}
```

**Eredmény:** egy futamban kb. 95 dekoráció (síkonként 16–25).

## Talajra ültetés

A pivot a modell alja (`anchor: "bottom"`), és minden elem a saját síkjának dűnemagasságán áll. A dűnefüggvényt a környezet exportálja:

```js
// game/src/world/OceanEnvironment.js
export function seabedHeight(x, z) { /* Three.js x és z; a visszatérési érték felfelé pozitív */ }

// game/src/entities/Actors.js – SeabedDecorationEntity
constructor(scene, kind, x, renderZ, scale, rotationY, shade = 1) {
  const groundY = WORLD.seabedY - seabedHeight(x - WORLD.width / 2, renderZ); // játéksík: y lefelé nő
  super(scene, `seabed-decoration-${kind}`, x, groundY + DECORATION.seabedOffsetY, {
    renderZ, collisionEnabled: false, hitbox: null, group: "decoration",
  });
  // Helyettesítő doboz (csak ha a modell nem töltődött be), a valódi méretből:
  const size = MODEL_SPECS[kind].meters * PIXELS_PER_METER * scale;
  scene.worldView.attachModelOrBox(this, kind, [size, size * 0.6, size * 0.7], DECORATION_FALLBACK_COLORS[kind] ?? 0x716d62, { scale });
  this.visual.rotation.y = rotationY;
  if (shade !== 1) this.applyShade(shade);
  this.opacity = 1;
  this.covers = renderZ > 0;
  if (this.covers) this.prepareCoverFade(scene);
}
```

## Sötétebb hátsó síkok

A második és harmadik hátsó sík modelljei sötétebbek, így a mélység jobban érzékelhető. A színt a példány saját (klónozott) anyagán szorozzuk; a sütött modellnél ([17](17-baked-static-models.md)) az anyag színe a csúcsszíneket szorozza, így az egész modell egyenletesen sötétedik.

```js
// SeabedDecorationEntity
applyShade(shade) {
  this.visual.traverse((child) => {
    for (const material of Array.isArray(child.material) ? child.material : child.material ? [child.material] : []) {
      material.color?.multiplyScalar(shade);
    }
  });
}
```

## Takaró síkok halványítása

Az elülső síkok a kamerához közelebb vannak, ezért a képközéphez képest `p`-szeres nagyításban és eltolva látszanak; a takarás-vizsgálat ezt a vetítést használja. Mivel a pivot a modell alja, a vizuál közepe fél magassággal feljebb van.

```js
prepareCoverFade(scene) {
  this.visual.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(this.visual).getSize(new THREE.Vector3());
  this.halfWidth = size.x / 2;
  this.halfHeight = size.y / 2;
  this.centerOffsetY = -this.halfHeight;
  const distance = scene.worldView.camera.position.z;
  this.projection = distance / (distance - this.renderZ);
  this.materials = [];
  this.visual.traverse((child) => {
    for (const material of Array.isArray(child.material) ? child.material : child.material ? [child.material] : []) {
      material.transparent = true; // a makeModel példányonként klónozza az anyagot
      this.materials.push(material);
    }
  });
}

coversAny(targets) {
  const scene = this.scene;
  const p = this.projection;
  const screenX = scene.cameraX + (this.x - scene.cameraX) * p;
  const screenY = scene.cameraY + (this.y + this.centerOffsetY - scene.cameraY) * p;
  return targets.some((target) => {
    if (!target?.active || target.destroyed) return false;
    const reach = target.hitbox ? Math.max(target.hitbox.rx ?? target.hitbox.radius, target.hitbox.ry ?? target.hitbox.radius) : 0;
    return Math.abs(target.x - screenX) < this.halfWidth * p + reach && Math.abs(target.y - screenY) < this.halfHeight * p + reach;
  });
}

update(dt) {
  if (!this.covers) return;
  const target = this.coversAny(this.scene.coverTargets()) ? DECORATION.coverOpacity : 1;
  const step = DECORATION.coverFadeRate * dt;
  this.opacity = Math.abs(target - this.opacity) <= step ? target : this.opacity + Math.sign(target - this.opacity) * step;
  for (const material of this.materials) material.opacity = this.opacity;
}
```

```js
// PlayScene – amit a dekoráció nem takarhat el
coverTargets() {
  return [this.player, ...this.sharks, ...this.urchins, ...this.pickups];
}
```

## Ellenőrzés

- `npm test` → `tests/layout-and-orientation.test.js`:
  - pontosan ezek a síkok vannak: −510, −340, −170, +170, +340;
  - a sorok sűrűek: legalább 10 elem soronként, a leghátsó síkon legalább 6;
  - a szomszédok között legalább `rowGap` hézag van, minden elem a szabad szakaszokon belül áll;
  - sziklafal nincs elöl;
  - a méret a síkra és fajtára vonatkozó korlátokon belül marad, a leghátsó síkon a minimum 150%;
  - csak a második és harmadik hátsó sík sötétebb (a harmadik a sötétebb).
- Dev konzol:

```js
const s = window.__oceanCatGame.scene.getScene("Play");
const decor = [...s.worldObjects.objects].filter((o) => o.collisionGroup === "decoration");
console.log(Object.groupBy(decor, (d) => d.renderZ));
```

- Böngészőben a mélyben: az elemek teljes magasságukban a talajon állnak; az elülső két sor a kép alján, a hátsó három fokozatosan feljebb, kisebben és (a 2–3.) sötétebben látszik. A macskát egy elülső szikla mögé téve a szikla 30%-os átlátszóságra halványul.

**Teljesítmény:** a sütött modellek miatt a kb. 95 dekoráció kb. 1 ms-ot ad a renderhez (GPU-szinkronnal mérve). Mérésnél hagyd ki az első néhány képkockát, mert akkor fordulnak a shaderek.

## Buktatók

- A `footprintFactor` csak a soron belüli távolságot szabályozza; a különböző síkok elemei takarhatják egymást, ez szándékos.
- Halványítás csak a z > 0 síkokon kell; a hátsó síkok soha nem takarnak.
- A dekoráció y-ját a tengerfenék dűnéjéből kell számolni; ha a dűnefüggvény változik, a dekoráció automatikusan követi.
