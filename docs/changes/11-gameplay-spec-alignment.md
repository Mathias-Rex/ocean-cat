# 11 – Kisebb spec-eltérések javítása

Öt önálló változtatás. Mindegyiknél megadjuk, melyik spec-mondat írja elő.

---

## 11.1 A hajó a felső sor középső képernyőjén van

**Spec (environment.md):** „A hajó a felső sor középső képernyőjén, a vízfelszínen lebeg.”

```js
// game/src/config/tuning.js
export const BOAT = Object.freeze({ x: VIEW.width * 1.5, /* = 1920, a 3 képernyő széles pálya közepe */ ... });
export const PLAYER = Object.freeze({ start: { offsetFromBoatX: 60, yBelowSurface: 150 }, ... });

// game/src/scenes/oceanStage.js – buildOceanStage(): a hajó a díszlet része (menü és játék is)
scene.boat = new BoatEntity(scene, BOAT.x, WORLD.surfaceY);

// PlayScene.create() – a díszlet után
this.player = new PlayerEntity(this, BOAT.x + PLAYER.start.offsetFromBoatX, WORLD.surfaceY + PLAYER.start.yBelowSurface);
this.cameraX = this.clampCameraX(this.player.x); // a kamera már az első képkockán a macskán van
this.cameraY = this.clampCameraY(this.player.y);
```

Ami a hajó helyétől függ, azt is át kellett írni:
- ellenség a kezdő képernyőn és egy biztonsági sávban körülötte **nem** jelenik meg (lásd [21](21-enemy-spawn-safe-zone.md));
- a palackot a hajótest alól (1730, 170) áthelyeztük (2700, 175)-re;
- a dekoráció a hajó két oldalán hagy szabad sávot ([09](09-seabed-decoration-layers.md)).

---

## 11.2 Folyamatos szigonycélzás ±90°-ban

**Spec (controls.md):** „A fej a macska előreirányához képest 90 fokkal felfelé vagy lefelé fordítható; a fel/le … bemenet állítja a szögét.”

Korábban csak három irány volt (0°, ±90°). Most a fel/le gomb folyamatosan forgatja a célzást, és elengedés után a célzás megmarad. A célzás a nézési irányhoz képest relatív, ezért megforduláskor tükröződik.

```js
// tuning.js – PLAYER
aimRate: Math.PI * 0.9,      // rad/s
maxAimRadians: Math.PI / 2,
aimLineLength: 170,

// Actors.js – PlayerEntity
this.aimOffset = 0;           // negatív = fel, pozitív = le

get aimHeading() {
  return this.facingX < 0 ? Math.PI - this.aimOffset : this.aimOffset; // balra nézve tükrözve
}

// update():
const aimInput = (input.down ? 1 : 0) - (input.up ? 1 : 0);
this.aimOffset = THREE.MathUtils.clamp(this.aimOffset + aimInput * PLAYER.aimRate * dt, -PLAYER.maxAimRadians, PLAYER.maxAimRadians);
```

**Célzóvonal** („a szigony célzási vonala a macska fejéből indul”): a szigony pivotjának gyereke, így automatikusan vele fordul:

```js
// HarpoonEntity
addAimLine() {
  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(24, 0, 0),
    new THREE.Vector3(24 + PLAYER.aimLineLength, 0, 0),
  ]);
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.45 }));
  line.userData.generatedGeometry = true;   // a detachEntity felszabadítja
  this.visual?.add(line);
}
```

---

## 11.3 Nehézségváltás futam közben

**Spec (game.md):** „a futam alatt a beállításokból módosítható; a módosítás az aktuális terület újraindításakor lép életbe.”

A szünetmenü → Beállítások panelen van nehézségválasztó (azonnal elmentve), a szünetmenüben pedig „Terület újraindítása” gomb, amely az elmentett beállításokkal indítja újra a futamot. Részletek: [10](10-pause-menu-and-settings.md).

---

## 11.4 Harapás- és sérülésanimáció

**Spec:** a cápa harapó animációt játszik le (enemy.md); sérüléskor a képernyő rövid vizuális jelzést ad, és a macska megfelelő animációt játszik le (cat.md).

A cápa GLB-ben csak egy klip van („Shark Swim – jaw and tail”), ezért a harapás procedurális:
1. a klip `timeScale`-je 3,5×-re nő (az állkapocs gyorsan csattog);
2. a cápa előrelendül;
3. utána egy ideig elhátrál, hogy ne „ragadjon” a macskára.

```js
// tuning.js – ENEMY.shark
bite: { durationMs: 450, animationSpeed: 3.5, lungeSpeed: 260, retreatMs: 900 },

// ThreeWorld
setAnimationSpeed(entity, speed) {
  const mixer = this.mixers.get(entity.id);
  if (mixer) mixer.timeScale = speed;
}

// SharkEntity
onCollision(other) {
  if (other.collisionGroup === "player" && this.stunnedMs <= 0) this.bite();
}
bite() {
  const bite = ENEMY.shark.bite;
  this.biteMs = bite.durationMs;
  this.retreatMs = bite.retreatMs;
  this.isChasing = false;
  this.world.setAnimationSpeed(this, bite.animationSpeed);
}
// update(): biteMs alatt előrelendülés, utána retreatMs ideig távolodás a macskától,
// a végén setAnimationSpeed(this, 1). Elkábítva (stun) az animáció 0,2×-es.
```

A macska sérülése: piros emisszív villanás a modellen és piros szél a képernyőn, a meglévő villogás (sérthetetlenség) mellett.

```js
// ThreeWorld
flash(entity, color, durationMs) {
  const object = this.entities.get(entity.id);
  const materials = [];
  object.traverse((child) => {
    for (const m of Array.isArray(child.material) ? child.material : child.material ? [child.material] : []) {
      if (m.emissive) materials.push({ material: m, original: m.emissive.clone() });
    }
  });
  this.flashes.set(entity.id, { materials, color: new THREE.Color(color), remaining: durationMs, duration: durationMs });
}
updateFlashes(deltaMs) { /* emissive = lerp(original, color, remaining / duration); 0-nál törli */ }

// PlayScene.damage()
this.worldView.flash(this.player, 0xff3b30, PLAYER.hurtFlashMs);
this.ui.flashDamage();
```

```js
// GameUi
flashDamage() {
  this.flashElement.classList.remove("is-active");
  void this.flashElement.offsetWidth;          // a CSS-animáció újraindításához
  this.flashElement.classList.add("is-active");
}
```

```css
#damage-flash { position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: radial-gradient(ellipse at center, transparent 45%, rgba(255, 40, 20, 0.55)); }
#damage-flash.is-active { animation: damage-flash 0.45s ease-out; }
@keyframes damage-flash { from { opacity: 1; } to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { #damage-flash.is-active { animation-duration: 0.01s; } }
```

---

## 11.5 A halászháló tartalma

**Spec (szemet.md):** „Ha a háló más szemetet tartalmaz, annak értéke hozzáadódik a háló 15 coin alapértékéhez. A benne lévő szemét nem foglal külön kapacitást.”

```js
// tuning.js – INITIAL_AREA.collectibles
{ itemId: "net", x: 2510, y: 1090, contents: ["bottle", "can"] },

// game/src/state/items.js
export function createPickupDefinition({ itemId, contents = [] }) {
  const definition = itemDefinition(itemId);
  const text = TEXT.items[itemId];
  const contentsValue = contents.reduce((sum, id) => sum + itemDefinition(id).value, 0);
  return {
    ...definition,
    value: definition.value + contentsValue,      // 15 + 10 + 10 = 35
    contents: [...contents],
    name: contents.length ? TEXT.items.withContents(text.name, contents.length) : text.name,
    shortName: text.short,
  };
}

// PickupEntity konstruktor: az egész bejegyzést kapja
constructor(scene, entry) {
  const definition = createPickupDefinition(entry);
  // ...
}
```

A háló egy tárgyként kerül a rakományba (egy kapacitásegység), és a terület szemétszámlálójában is egynek számít.

## Ellenőrzés

`npm test` → `tests/rules.test.js` („adds the value of trash inside a net”). Böngészőben: a szünetmenü, a célzóvonal és a harapás látható; a harapás −1 életet, piros villanást és rövid hátrálást okoz.
