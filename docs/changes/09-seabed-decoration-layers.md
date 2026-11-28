# 09 – Tengerfenéki dekoráció: síkok, átfedésmentes elhelyezés, halványítás

> **Frissítés:** a sávos elhelyezést balról jobbra pakolás váltotta, két új modellel (kavics, sziklafal) és súlyozott választással; az `itemsPerLayer` megszűnt. Részletek: [17](17-dense-decorations-and-baked-models.md). Az alábbi sávos kód a korábbi állapotot mutatja.

## Követelmény

- A játéksíkban (z = 0) nincs dekoráció.
- Két sor van a játéksík előtt (takaró sorok) és kettő mögötte (takart sorok), egymástól egyenlő Z-távolságra.
- Egy soron belül két elem nem kerülhet közel azonos pozícióra.
- A hajó környéke szabad.
- A takaró sorok nem takarhatják el a macskát, az ellenségeket és a szemetet (spec/environment.md): ilyenkor áttetszővé halványulnak.

## Konfiguráció

```js
// game/src/config/tuning.js
export const DECORATION = Object.freeze({
  kinds: ["seabedRock", "coralReef"],
  layersPerSide: 2,     // 2 sík előtte, 2 mögötte
  layerSpacing: 110,    // z = ±110, ±220
  itemsPerLayer: 4,
  horizontalPadding: 90,
  boatClearance: 320,   // ±320 px a hajó x-étől szabad
  rowGap: 40,           // legalább ennyi hézag szomszédok között
  footprintFactor: 1.2, // ráhagyás a függőleges tengely körüli véletlen forgatásra
  seabedOffsetY: 0,
  minScalePercent: 75,
  maxScalePercent: 150,
  coverOpacity: 0.3,
  coverFadeRate: 4,     // átlátszóság-változás másodpercenként
});
```

## Elhelyezés: tiszta függvény, sávokkal

Fájl: `game/src/world/decorationLayout.js`. Nincs benne Phaser vagy Three.js, ezért tesztelhető.

Az ötlet: a szabad szakaszokat (a hajótól balra és jobbra) soronként egyenlő **sávokra** (slot) osztjuk, és minden sávba pontosan egy elem kerül, a sávon belül véletlen helyre, de úgy, hogy a sáv széléig is elférjen. Így két szomszéd sosem lóghat egymásba.

```js
export function freeSegments(boatX) {
  const left = { start: DECORATION.horizontalPadding, end: boatX - DECORATION.boatClearance };
  const right = { start: boatX + DECORATION.boatClearance, end: WORLD.width - DECORATION.horizontalPadding };
  return [left, right].filter((segment) => segment.end - segment.start > 0);
}

export function footprintHalfWidth(kind, scale) {
  return (MODEL_SPECS[kind].meters * PIXELS_PER_METER * scale * DECORATION.footprintFactor) / 2;
}

export function layoutDecorations({ boatX, random = Math.random }) {
  const segments = freeSegments(boatX);
  const totalWidth = segments.reduce((sum, s) => sum + s.end - s.start, 0);
  const placements = [];
  for (const side of [-1, 1]) {
    for (let level = 1; level <= DECORATION.layersPerSide; level += 1) {
      const renderZ = side * level * DECORATION.layerSpacing;            // -220, -110, 110, 220
      let remaining = DECORATION.itemsPerLayer;
      segments.forEach((segment, index) => {
        const width = segment.end - segment.start;
        const count = index === segments.length - 1 ? remaining          // a kerekítési maradék az utolsóé
          : Math.round((DECORATION.itemsPerLayer * width) / totalWidth);
        remaining -= count;
        const slotWidth = width / Math.max(1, count);
        for (let slot = 0; slot < count; slot += 1) {
          const kind = DECORATION.kinds[Math.floor(random() * DECORATION.kinds.length)];
          let scale = (DECORATION.minScalePercent + random() * (DECORATION.maxScalePercent - DECORATION.minScalePercent)) / 100;
          const maxHalf = (slotWidth - DECORATION.rowGap) / 2;
          const half = footprintHalfWidth(kind, scale);
          if (half > maxHalf) scale *= maxHalf / half;                   // ha nem fér el, kicsinyítjük
          const halfWidth = footprintHalfWidth(kind, scale);
          const free = Math.max(0, slotWidth - DECORATION.rowGap - halfWidth * 2);
          const x = segment.start + slot * slotWidth + DECORATION.rowGap / 2 + halfWidth + random() * free;
          placements.push({ kind, x, renderZ, scale, rotationY: random() * Math.PI * 2 });
        }
      });
    }
  }
  return placements;
}
```

A scene csak létrehozza az entitásokat:

```js
// PlayScene
spawnSeabedDecorations() {
  for (const p of layoutDecorations({ boatX: BOAT.x })) {
    new SeabedDecorationEntity(this, p.kind, p.x, p.renderZ, p.scale, p.rotationY);
  }
}
```

## Takaró sorok halványítása

Az elülső síkok (z > 0) a kamerához közelebb vannak, ezért a képernyő közepe körül nagyítva (`p = D / (D − z)`) és eltolva látszanak. A takarás vizsgálata ezt a vetítést használja:

```js
// game/src/entities/Actors.js – SeabedDecorationEntity
prepareCoverFade(scene) {
  this.visual.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(this.visual).getSize(new THREE.Vector3());
  this.halfWidth = size.x / 2;
  this.halfHeight = size.y / 2;
  const distance = scene.worldView.camera.position.z;
  this.projection = distance / (distance - this.renderZ);
  this.materials = [];
  this.visual.traverse((child) => {
    for (const material of Array.isArray(child.material) ? child.material : child.material ? [child.material] : []) {
      material.transparent = true;    // a materialok példányonként klónozottak, így ez nem hat más modellre
      this.materials.push(material);
    }
  });
}

coversAny(targets) {
  const { cameraX, cameraY } = this.scene;
  const p = this.projection;
  const screenX = cameraX + (this.x - cameraX) * p;   // hová vetül a játéksíkra
  const screenY = cameraY + (this.y - cameraY) * p;
  return targets.some((target) => {
    if (!target?.active || target.destroyed) return false;
    const reach = target.hitbox ? Math.max(target.hitbox.rx ?? target.hitbox.radius, target.hitbox.ry ?? target.hitbox.radius) : 0;
    return Math.abs(target.x - screenX) < this.halfWidth * p + reach && Math.abs(target.y - screenY) < this.halfHeight * p + reach;
  });
}

update(dt) {
  if (!this.covers) return; // covers = renderZ > 0
  const target = this.coversAny(this.scene.coverTargets()) ? DECORATION.coverOpacity : 1;
  const step = DECORATION.coverFadeRate * dt;
  this.opacity = Math.abs(target - this.opacity) <= step ? target : this.opacity + Math.sign(target - this.opacity) * step;
  for (const material of this.materials) material.opacity = this.opacity;
}
```

```js
// PlayScene – mit nem takarhat el a dekoráció
coverTargets() {
  return [this.player, ...this.sharks, ...this.urchins, ...this.pickups];
}
```

## Ellenőrzés

- `npm test` → `tests/layout-and-orientation.test.js`: öt különböző seeddel ellenőrzi, hogy pontosan 4 sík van (±110, ±220), soronként 4 elem, a szomszédok nem fednek át, és a hajó környéke szabad.
- Böngészőben: a macskát egy elülső szikla mögé téve a szikla kb. 0,2 mp alatt 30%-os átlátszóságra halványul.

## Buktatók

- A `footprintFactor` nélkül egy elforgatott korallzátony szélesebb lehet a `meters` értéknél.
- A halványítás csak a z > 0 síkokra kell; a hátsó síkok soha nem takarnak.
