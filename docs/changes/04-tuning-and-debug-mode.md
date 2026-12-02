# 04 – Hangolás egy helyen és a debug mód szétválasztása

## 4.1 Minden hangolási szám a `tuning.js`-ben

**Probléma:** több érték be volt égetve a kódba (pl. `60` mp oxigén, `5000` ms, `0.5` élet, `1000` ms sérthetetlenség, `190` px dokk-sugár, `85` px felvételi sugár). A UI-szövegekben is szerepeltek számok („8 másodperc”, „3 tárgy”, „+25%”).

**Szabály:** ha a specben egy szám „kiinduló érték”, akkor a `game/src/config/tuning.js`-ben a helye, és a kód meg a szöveg is onnan olvassa.

```js
// game/src/config/tuning.js (részlet)
export const PLAYER = Object.freeze({
  startLives: 3, baseCapacity: 3, speed: 300, finMultiplier: 1.5,
  surfaceSpeed: 300, autoSurfaceSpeed: 175,
  pickupHoldMs: 2000, pickupRadius: 95, invulnerableMs: 1000,
  start: { offsetFromBoatX: 60, yBelowSurface: 150 },
  surfaceClearance: 6, swimTopBelowSurface: 18, bottomClearance: 15, // lásd 20
  harpoonOffset: 40, spearSpawnOffset: 62,
  aimRate: Math.PI * 0.9, maxAimRadians: Math.PI / 2, aimLineLength: 170,
  hurtFlashMs: 450,
  collision: { type: "ellipse", rx: 46, ry: 26, offsetX: 0, offsetY: 0 },
});

export const OXYGEN = Object.freeze({
  baseSeconds: 60, refillSeconds: 8, damageEveryMs: 5000, damageLives: 0.5,
  warningPercent: 25, criticalPercent: 10, upgradePercent: 25, maxUpgrades: 4,
});
```

**Előtte / utána:**

```js
// ELŐTTE (Actors.js)
state.oxygen = Math.max(0, state.oxygen - dt / (60 * state.oxygenCapacityMultiplier));
while (state.oxygenDamageMs >= 5000) { state.oxygenDamageMs -= 5000; this.scene.damage(0.5, "Oxigen nelkul"); }

// UTÁNA (OxygenSystem.js)
const capacitySeconds = OXYGEN.baseSeconds * state.oxygenCapacityMultiplier;
state.oxygen = Math.max(0, state.oxygen - deltaSeconds / capacitySeconds);
while (state.oxygenDamageMs >= OXYGEN.damageEveryMs) { state.oxygenDamageMs -= OXYGEN.damageEveryMs; onDamage(OXYGEN.damageLives); }
```

UI-szöveg a konfigból:

```js
// game/src/i18n/hu.js
footer: (seconds) => `Oxigénfeltöltés 0–100%: ${seconds} mp. A világ ezalatt megáll.`,
// GameUi
`<span>${TEXT.dock.footer(OXYGEN.refillSeconds)}</span>`
```

**Ellenőrzés:** `grep -rnE "\b(5000|190|85)\b" game/src --include=*.js` ne találjon hangolási számot a `tuning.js`-en kívül.

## 4.2 Debug mód: külön flagek, csak fejlesztéskor alapból bekapcsolva

**Probléma:** a `CollisionSystem.debugEnabled` egyszerre jelentette a hitbox-megjelenítést és a halhatatlanságot, és `enabledByDefault: true` volt, így a GitHub Pages-en a játék nem volt elveszíthető. A spec ellentmondott önmagának (`controls.md` és `environment.md`).

**Döntés (a felhasználóé):** a dev szerveren alapból be, a kiadott buildben alapból ki. Az F2 mindkettőben kapcsolja.

```js
// game/src/config/tuning.js
export const DEBUG = Object.freeze({
  toggleKey: "F2",
  showHitboxesByDefault: import.meta.env.DEV, // Vite: npm run dev → true, npm run build → false
  godModeByDefault: import.meta.env.DEV,
});
```

```js
// game/src/scenes/GameScenes.js – PlayScene
this.debug = { hitboxes: DEBUG.showHitboxesByDefault, godMode: DEBUG.godModeByDefault };
this.collisionSystem = new CollisionSystem(this.worldView, this.worldObjects, { showHitboxes: this.debug.hitboxes });

toggleDebug() {
  const enabled = !(this.debug.hitboxes || this.debug.godMode);
  this.debug.hitboxes = enabled;
  this.debug.godMode = enabled;
  this.collisionSystem.setShowHitboxes(enabled);
  if (enabled) {
    this.oxygen.fill(this.player);
    this.state.lives = PLAYER.startLives + this.state.upgrades.extraLife;
  }
  this.ui.toast(TEXT.toast.debug(enabled));
}

damage(amount, reason, ignoreInvulnerability = false) {
  if (this.debug.godMode || this.terminal) return; // halhatatlanság itt, nem az ütközésrendszerben
  // ...
}
```

A két flag azért külön, hogy később külön billentyűre lehessen tenni őket; ma az F2 együtt kapcsolja a kettőt (spec).

**Spec:** a `spec/controls.md` és a `spec/environment.md` ugyanezt írja le.

**Buktató:** az `import.meta.env.DEV` csak Vite/Vitest alatt létezik. Node-ból közvetlenül importálva a `tuning.js` hibát dobna; teszteld Vitesttel.
