# 23 – Élő tenger a főmenü mögött; új játékkor minden újonnan jön létre

## Kérés

- A főmenü (ahol a nehézséget lehet beállítani) mögött éljen a tenger: a hajó ringatózzon, a cápák úszkáljanak.
- A macska ne legyen ott.
- Új játék indításakor a macska, a cápák és minden más az inicializálás során jöjjön létre.

## Előtte

A főmenü alatt a canvas üres volt: csak a CSS háttér látszott, mert a Three.js világot (`ThreeWorld`) és minden entitást kizárólag a `PlayScene.create()` hozott létre.

## Megoldás

### 1. Közös díszletépítő: `game/src/scenes/oceanStage.js`

A tengeri díszletet (renderer és kamera, entitás-regiszter, ütközésrendszer, környezet, dekorációk, hajó, buborékok) egy függvény építi fel. A főmenü és a játék is ezt hívja, és mindkettő a saját, új példányát kapja. A játékmenet objektumait (macska, szemét, ellenségek) csak a játék adja hozzá.

```js
// game/src/scenes/oceanStage.js
export function buildOceanStage(scene, models, { showHitboxes = false } = {}) {
  scene.worldView = new ThreeWorld(document.querySelector("#world-canvas"), models, document.querySelector("#depth-shade"));
  scene.worldObjects = new WorldObjectRegistry();
  scene.collisionSystem = new CollisionSystem(scene.worldView, scene.worldObjects, { showHitboxes });
  scene.environment = new EnvironmentEntity(scene);
  for (const p of layoutDecorations({ boatX: BOAT.x })) {
    new SeabedDecorationEntity(scene, p.kind, p.x, p.renderZ, p.scale, p.rotationY, p.shade);
  }
  scene.boat = new BoatEntity(scene, BOAT.x, WORLD.surfaceY);
  for (let i = 0; i < BUBBLES.count; i += 1) {
    const x = Math.random() * WORLD.width;
    const y = WORLD.surfaceY + 80 + Math.random() * (WORLD.seabedY - WORLD.surfaceY - 100);
    new BubbleEntity(scene, x, y, BUBBLES.minRadius + Math.random() * (BUBBLES.maxRadius - BUBBLES.minRadius));
  }
}

export function destroyOceanStage(scene) {
  scene.worldObjects?.destroyAll();
  scene.worldView?.destroy();
  scene.worldView = null;
}

export function spawnMenuSharks(scene, random = Math.random) {
  const patrolBounds = menuSharkPatrolBounds();
  return menuSharkSlots(random).map((slot) => new SharkEntity(scene, slot.x, slot.y, { patrolBounds }));
}
```

**Szerződés:** az entitások a scene-től ezt várják az első `update` előtt:
- `scene.state.elapsedSeconds` (hajó ringása, buborékok);
- `scene.cameraX` és `scene.cameraY`, valamint `scene.coverTargets()` (a takaró dekorációk halványítása);
- `scene.player`, amely lehet `null`: ilyenkor a cápa csak járőrözik.

### 2. A főmenü díszlete

```js
// game/src/scenes/GameScenes.js – MenuScene
create() {
  const app = this.registry.get(APP_KEY);
  // Élő háttér: a kezdő képernyő a ringatózó hajóval és járőröző cápákkal, macska nélkül.
  // Ebből semmi nem kerül át a játékba; a játék a saját világát a nulláról építi fel.
  this.state = { elapsedSeconds: 0 };
  this.player = null;
  this.cameraX = BOAT.x;                 // a kezdő képernyő közepe
  this.cameraY = VIEW.height / 2;
  buildOceanStage(this, app.models);
  this.sharks = spawnMenuSharks(this);
  this.worldObjects.syncAll();
  this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => destroyOceanStage(this));
  // ...zene, UI-akciók, Escape-kezelés, showMenu() – változatlan
}

coverTargets() {
  return this.sharks; // a takaró dekoráció a mögötte úszó cápánál halványul
}

update(_time, deltaMs) {
  if (!this.worldView) return;
  const dt = Math.min(deltaMs / 1000, 0.05);
  this.state.elapsedSeconds += dt;
  this.worldObjects.update(dt, dt * 1000);
  this.worldView.update(dt, {
    cameraX: this.cameraX, cameraY: this.cameraY, focusX: this.cameraX, focusY: this.cameraY,
    depth: MENU_OCEAN.depth,
  });
}
```

A menüben nincs ütközésvizsgálat (`collisionSystem.update()` nem fut), és nincs debug-körvonal.

### 3. Menücápák: saját sáv, macska nélkül csak járőrözés

```js
// game/src/config/tuning.js
export const MENU_OCEAN = Object.freeze({
  sharkCount: 3,
  sharkMinY: 330,
  sharkMaxY: 640,
  sharkTurnMargin: 260, // ennyivel a látható képernyőn kívül fordulnak meg
  depth: 0.12,          // a víz színe és fénye a menü alatt (0 = felszín, 1 = fenék)
});
```

```js
// game/src/world/enemySpawns.js – tiszta függvények, tesztelve
export function menuSharkSlots(random = Math.random) {
  const left = BOAT.x - VIEW.width / 2;
  const count = MENU_OCEAN.sharkCount;
  const laneHeight = (MENU_OCEAN.sharkMaxY - MENU_OCEAN.sharkMinY) / count;
  return Array.from({ length: count }, (_, i) => ({
    x: left + ((i + 0.2 + random() * 0.6) * VIEW.width) / count,                          // saját vízszintes szelet
    y: MENU_OCEAN.sharkMinY + (((i * 2) % count) + 0.25 + random() * 0.5) * laneHeight,  // saját mélységsáv
  }));
}

export function menuSharkPatrolBounds() {
  const left = BOAT.x - VIEW.width / 2;
  return { minX: left - MENU_OCEAN.sharkTurnMargin, maxX: left + VIEW.width + MENU_OCEAN.sharkTurnMargin };
}
```

A `SharkEntity` két kis bővítést kapott:

```js
// game/src/entities/Actors.js
constructor(scene, x, y, { patrolBounds = null } = {}) {
  // ...
  this.patrolBounds = patrolBounds ?? { minX: WORLD.edgePadding, maxX: WORLD.width - WORLD.edgePadding };
}

// update() – járőrözés és üldözés
const dist = player ? Math.hypot(player.x - this.x, player.y - this.y) : Infinity; // macska nélkül nem üldöz
// ...
if (this.x <= this.patrolBounds.minX) this.direction = 1;   // a régi szabály: a világ széle
if (this.x >= this.patrolBounds.maxX) this.direction = -1;
```

A sávokra osztás azért kellett, mert tisztán véletlen helyekkel két cápa egymásra kerülhetett.

### 4. A játék a nulláról épít

```js
// PlayScene.create()
// Minden futamhoz minden újonnan jön létre: előbb a díszlet, utána a macska, a szemét és az ellenségek.
buildOceanStage(this, app.models, { showHitboxes: this.debug.hitboxes });
this.oxygen = new OxygenSystem(this.state);
this.controls = new InputController(/* ... */);
// ...
this.player = new PlayerEntity(this, BOAT.x + PLAYER.start.offsetFromBoatX, WORLD.surfaceY + PLAYER.start.yBelowSurface);
for (const entry of this.state.area.collectibles) this.pickups.push(new PickupEntity(this, entry));
this.spawnEnemies(); // a kezdő képernyőn kívül (21)

// PlayScene.cleanup()
this.controls?.destroy();
this.controls = null;
destroyOceanStage(this);
```

Váltáskor a Phaser előbb leállítja a menüt (a `SHUTDOWN` lebontja a menü díszletét és cápáit), utána indítja a játékot, amely új díszletet épít. Főmenübe lépéskor fordítva történik.

## Ellenőrzés

- `npm test` → `tests/menu-ocean.test.js`: a menücápák a látható kezdő képernyőn indulnak, külön szeletben és mélységsávban, és a képernyőn kívül fordulnak meg.
- Dev konzol:

```js
const g = window.__oceanCatGame;
const menu = g.scene.getScene("Menu");
console.log(menu.player, menu.sharks.length);           // null 3
const before = menu.boat.y;
for (let i = 0; i < 90; i++) menu.update(0, 16);
console.log(menu.boat.y !== before, menu.boat.rotation); // ringatózik

const menuShark = menu.sharks[0];
document.querySelector("[data-action=start-run]").click();
setTimeout(() => {
  const play = g.scene.getScene("Play");
  console.log(menu.worldView, menuShark.destroyed);     // null true → a menü díszlete megszűnt
  console.log(Boolean(play.player), play.sharks.length); // true, a nehézség szerinti darabszám
}, 2500);
```

## Érintett fájlok

- `game/src/scenes/oceanStage.js` (új), `game/src/scenes/GameScenes.js`
- `game/src/entities/Actors.js` (`SharkEntity`), `game/src/world/enemySpawns.js`, `game/src/config/tuning.js` (`MENU_OCEAN`)
- `game/tests/menu-ocean.test.js` (új), `spec/menu.md`
