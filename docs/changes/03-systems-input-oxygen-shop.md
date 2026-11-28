# 03 – Rendszerek: bemenet, oxigén, bolt, frissítési sorrend, dokkolás

## Probléma

A `PlayerEntity.update` a mozgáson túl kezelte az oxigént, a globális játékidőt, a cápa-fenyegetést és a dokkolást. A `PlayScene` maga dolgozta fel a nyers billentyűeseményeket. Emiatt a logika nehezen volt követhető és tesztelhető, és a regisztrációs sorrendtől függött.

## Új modulok

| Fájl | Felelősség |
|---|---|
| `game/src/systems/InputController.js` | billentyűkiosztás → szándékok (`up/down/left/right/collect`), lövés, Escape, F2, blur |
| `game/src/systems/OxygenSystem.js` | fogyás, feltöltés a hajónál, oxigénhiány → feljövés és sebzés |
| `game/src/systems/Shop.js` | tiszta boltszabályok (ár, korlát, hiányzó coin) |
| `game/src/state/items.js` | szemétleírás (`value`, név, háló tartalma) |

### InputController

```js
// game/src/systems/InputController.js (lényeg)
const LAYOUTS = Object.freeze({
  arrows: { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" },
  wasd: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" },
});

export default class InputController {
  constructor(layout, { onPause = () => {}, onToggleDebug = () => {}, onCollectReleased = () => {} } = {}) {
    this.keys = LAYOUTS[layout] ?? LAYOUTS.arrows;
    this.state = { up: false, down: false, left: false, right: false, collect: false };
    this.firePressed = false;
    // keydown, keyup, blur, visibilitychange figyelők...
  }

  setLayout(layout) { this.keys = LAYOUTS[layout] ?? LAYOUTS.arrows; this.release(); }

  keyDown(event) {
    // Ha egy menügomb/beviteli mező van fókuszban, a Space/nyilak az övé, nem a játéké.
    const onUiControl = event.target instanceof Element && Boolean(event.target.closest("button, input, select"));
    for (const [intent, code] of Object.entries(this.keys)) if (event.code === code && !onUiControl) this.state[intent] = true;
    if (event.code === "KeyE" && !onUiControl) this.state.collect = true;
    if (event.code === "Space" && !onUiControl) {
      event.preventDefault();
      if (!event.repeat) this.firePressed = true;
    }
    if (event.code === "Escape" && !event.repeat) this.callbacks.onPause();
    if (event.code === DEBUG.toggleKey) {
      event.preventDefault();
      if (!event.repeat) this.callbacks.onToggleDebug();
    }
  }

  consumeFire() { const pressed = this.firePressed; this.firePressed = false; return pressed; }
}
```

Használat a scene-ben (a Phaser `Scene`-nek van saját `input` mezője, ezért a név **`controls`**):

```js
this.controls = new InputController(this.state.controls, {
  onPause: () => this.handleEscape(),
  onToggleDebug: () => this.toggleDebug(),
  onCollectReleased: () => { if (this.player) this.player.pickupMs = 0; },
});
// PlayerEntity.update:
const input = this.scene.controls.state;
```

### OxygenSystem

```js
// game/src/systems/OxygenSystem.js
export default class OxygenSystem {
  constructor(state) { this.state = state; }

  refill(deltaSeconds, player) {           // a hajónál, a menü alatt is
    this.state.refillProgress += deltaSeconds;
    this.state.oxygen = Math.min(1, this.state.oxygen + deltaSeconds / OXYGEN.refillSeconds);
    this.state.oxygenDamageMs = 0;
    player.autoSurface = false;
    player.hasSurfaced = false;
  }

  update(deltaSeconds, deltaMs, player, { godMode = false, onDamage = () => {} } = {}) {
    const state = this.state;
    if (godMode) { this.fill(player); return; }
    const capacitySeconds = OXYGEN.baseSeconds * state.oxygenCapacityMultiplier;
    if (state.oxygen > 0) state.oxygen = Math.max(0, state.oxygen - deltaSeconds / capacitySeconds);
    if (state.oxygen <= 0 && !player.hasSurfaced && !player.autoSurface) {
      player.autoSurface = true;             // a PlayerEntity ettől felfelé úszik
      state.oxygenDamageMs = 0;
    }
    if (!player.autoSurface) { state.oxygenDamageMs = 0; return; }
    state.oxygenDamageMs += deltaMs;          // az első fél élet egy teljes intervallum után vész el
    while (state.oxygenDamageMs >= OXYGEN.damageEveryMs) {
      state.oxygenDamageMs -= OXYGEN.damageEveryMs;
      onDamage(OXYGEN.damageLives);
    }
  }
}
```

### Shop (tiszta függvények)

```js
// game/src/systems/Shop.js
export function missingCoins(state, id) { const rule = SHOP[id]; return rule ? Math.max(0, rule.price - state.coins) : 0; }
export function isMaxed(state, id) { const rule = SHOP[id]; return !rule || (state.upgrades[id] ?? 0) >= rule.maxPurchases; }
export function canBuy(state, id) { return !isMaxed(state, id) && missingCoins(state, id) === 0; }
export function applyPurchase(state, id) {
  if (!canBuy(state, id)) return false;
  state.coins -= SHOP[id].price;
  state.upgrades[id] = (state.upgrades[id] ?? 0) + 1;
  if (id === "extraLife") state.lives += 1;
  return true;
}
```

A scene csak a mellékhatást végzi el:

```js
buy(id) {
  if (!applyPurchase(this.state, id)) return;
  if (id === "harpoon") this.harpoon = new HarpoonEntity(this, this.player);
  this.ui.showDock(this.state);
}
```

## Frissítési sorrend (`PlayScene.update`)

```js
update(_time, deltaMs) {
  if (!this.worldView || this.terminal) return;
  const dt = Math.min(deltaMs / 1000, 0.05);   // egy lassú képkocka se ugorjon nagyot
  const stepMs = dt * 1000;
  if (this.atDock) {
    this.oxygen.refill(dt, this.player);
    this.ui.updateDockOxygen(this.state.oxygen);
  } else if (!this.paused) {
    this.state.elapsedSeconds += dt;                         // 1. idő
    this.oxygen.update(dt, stepMs, this.player, {           // 2. oxigén
      godMode: this.debug.godMode,
      onDamage: (amount) => this.damage(amount, TEXT.damage.oxygen, true),
    });
    this.worldObjects.update(dt, stepMs);                    // 3. entitások + syncVisual
    if (this.controls.consumeFire()) this.player.fireHarpoon(); // 4. lövés
    this.collisionSystem.update();                           // 5. ütközés
    this.checkDock();                                        // 6. dokkolás
    this.state.threatNearby = this.sharks.some((s) => s.isChasing); // 7. fenyegetés
    this.updateHud();                                        // 8. HUD
    this.cameraX = this.clampCameraX(this.player.x);         // 9. kamera
    this.cameraY = this.clampCameraY(this.player.y);
  }
  if (this.terminal) return;
  // 10. render (szünetben 0 idővel, hogy a kép megmaradjon)
}
```

## Dokkolás a hajó hitboxával

Korábban kétféle igazság volt: egy 190 px-es távolságmérés és a hajó hitboxa. Most csak a hitbox számít:

```js
// tuning.js
export const BOAT = Object.freeze({
  x: VIEW.width * 1.5,
  draft: 42,
  collision: { type: "ellipse", rx: 260, ry: 80, offsetX: 0, offsetY: -60 },
});

// PlayScene
checkDock() {
  const touching = hitboxesOverlap(this.player, this.boat);
  if (!touching) this.dockLock = false;      // eltávolodott → újra élesedik
  if (touching && !this.dockLock && !this.atDock) {
    this.atDock = true;
    this.dockLock = true;
    this.controls.release();
    this.ui.showDock(this.state);
  }
}
// create(): this.dockLock = true;  → induláskor nem nyílik meg rögtön a bolt
```

A hajó `collisionEnabled: false`, így nem vesz részt az ütközési eseményekben, csak a dokkolás vizsgálja.

## Ellenőrzés

`npm test` → a `tests/rules.test.js` lefedi a `RunState`-et, a `Shop`-ot és az `OxygenSystem`-et.
