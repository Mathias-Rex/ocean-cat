# 20 – A macska nem repülhet ki a vízből

## Tünet

Felfelé úszva a macska kb. két „fekvő macskányi” magasságig kiemelkedett a víz fölé, és a levegőben lebegett.

## Ok

A függőleges korlát a felszínvonal **fölé** engedte a macska középpontját:

```js
// HIBÁS (régi PlayerEntity.update vége)
this.y = THREE.MathUtils.clamp(this.y, WORLD.surfaceY - PLAYER.topClearance /* 35 */, WORLD.seabedY - PLAYER.bottomClearance);
```

A macska 120 px/m-es skálán ([05](05-model-scale-and-assets.md)) kb. 57 px magas, így a középpontja 35 px-rel a felszín fölött azt jelentette, hogy az egész teste a víz fölött volt. A korlát ráadásul úszás közben és oxigénhiánnyal való feljövéskor is ugyanaz volt.

## Megoldás

Két külön határ (spec/cat.md):
- **úszás közben** a macska a vízben marad: a középpontja legalább `swimTopBelowSurface` px-rel a felszín alatt van, a háta éppen a felszínig ér;
- **oxigén nélkül** (`autoSurface` vagy `hasSurfaced`) a felszínre jön fel, és félig kiemelkedve lebeg rajta.

```js
// game/src/config/tuning.js – PLAYER (a régi topClearance megszűnt)
// Oxigén nélkül a macska a felszínen lebeg: a középpontja ennyi px-rel a felszínvonal fölött (félig kint).
surfaceClearance: 6,
// Úszás közben a vízben marad: a középpontja legalább ennyi px-rel a felszínvonal alatt
// (a hitbox ry = 26, így a háta éppen a felszín alatt van).
swimTopBelowSurface: 18,
```

```js
// game/src/entities/Actors.js – PlayerEntity.update()
const surfaceLimit = WORLD.surfaceY - PLAYER.surfaceClearance; // az auto-feljövés célja is ez
// ...mozgás...
this.x = clampX(this.x);
// Úszás közben a macska a vízben marad; csak oxigén nélkül jön fel a felszínvonalig.
const atSurface = this.autoSurface || this.hasSurfaced;
const topY = atSurface ? surfaceLimit : WORLD.surfaceY + PLAYER.swimTopBelowSurface;
this.y = THREE.MathUtils.clamp(this.y, topY, WORLD.seabedY - PLAYER.bottomClearance);
```

A dokkolás továbbra is működik: a hajó hitboxának alja (`surfaceY + 62`) mélyebben van, mint a macska legmagasabb úszópozíciója (`surfaceY + 18`, `ry = 26`), így a két hitbox átfed.

## Ellenőrzés (dev konzol)

```js
const s = window.__oceanCatGame.scene.getScene("Play");
s.player.x = 2600; s.player.y = 400;
window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowUp" }));
for (let i = 0; i < 120; i++) s.update(0, 16);
window.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowUp" }));
console.log(s.player.y);            // 168 = surfaceY (150) + 18 → a vízben

s.debug.godMode = false; s.state.oxygen = 0; s.player.y = 500;
for (let i = 0; i < 200; i++) s.update(0, 16);
console.log(s.player.y, s.player.hasSurfaced); // 144 true → félig kint, a felszínen lebeg
```

## Érintett fájlok

- `game/src/config/tuning.js` (`PLAYER.surfaceClearance`, `PLAYER.swimTopBelowSurface`; a `topClearance` törölve)
- `game/src/entities/Actors.js` (`PlayerEntity.update`)
- `spec/cat.md`
