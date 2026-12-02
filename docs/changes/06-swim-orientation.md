# 06 – Úszó orientáció: haladási irány és hassal lefelé

## Követelmény (spec/cat.md)

Minden úszó elem (macska, cápa, szigony, lövedék):
- a képernyőre merőleges tengely (Z) körül a haladási irányba fordul;
- a hossztengelye körül úgy fordul, hogy a hasa mindig a tengerfenék felé nézzen (sosem úszik a hátán);
- irányváltáskor az orr felfelé ível át, közben a test a hossztengelye körül átfordul;
- mozgás nélkül vízszintesbe áll.

## A régi hiba

```js
// HIBÁS (régi PlayerEntity)
cat.rotation.y = Math.PI / 2;        // oldalprofil
this.visual.rotation.z = -rotation;  // „bólintás”
```

A Three.js alapértelmezett Euler-sorrendje `XYZ`, így a Z forgás **a modell saját keretében, a Y forgás előtt** hat. A macska saját Z tengelye a hossztengelye, ezért a „bólintás” valójában a hossztengely körüli forgás volt, és a macska a hasát mutatta.

## A megoldás: `SwimOrientation`

A forgatást két kvaternióból rakjuk össze, rögzített sorrendben: **előbb a roll a modell hossztengelye (X) körül, utána a heading a képernyő normálisa (Z) körül.** Ehhez minden modellnek +X felé kell néznie, +Y felfelé ([05](05-model-scale-and-assets.md), `forward`).

```js
// game/src/entities/SwimOrientation.js
import * as THREE from "three";
import { SWIM } from "../config/tuning.js"; // { turnRate: 9, rollRate: 12 } rad/s

const SCREEN_NORMAL = new THREE.Vector3(0, 0, 1);
const LONG_AXIS = new THREE.Vector3(1, 0, 0);
const headingQuaternion = new THREE.Quaternion();
const rollQuaternion = new THREE.Quaternion();
const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

// Balra haladva (cos < 0) 180°-os roll kell, jobbra 0. Pontosan függőlegesen megtartjuk az előzőt.
function rollFor(heading, current) {
  const horizontal = Math.cos(heading);
  if (horizontal < -0.05) return Math.PI;
  if (horizontal > 0.05) return 0;
  return current;
}

export default class SwimOrientation {
  constructor(heading = 0) {
    this.heading = wrapAngle(heading);
    this.rollTarget = rollFor(this.heading, 0);
    this.roll = this.rollTarget;
  }

  snap(heading) { /* azonnal beállítja a headinget és a rollt (pl. lövedék) */ }

  update(deltaSeconds, targetHeading, turnRate = SWIM.turnRate) {
    let delta = wrapAngle(targetHeading - this.heading);
    // Teljes megfordulásnál az orr mindig felfelé (képernyőn -Y) ível át.
    if (Math.abs(delta) > Math.PI - 1e-3) delta = Math.cos(this.heading) < 0 ? Math.PI : -Math.PI;
    this.heading = wrapAngle(this.heading + Math.sign(delta) * Math.min(Math.abs(delta), turnRate * deltaSeconds));
    this.rollTarget = rollFor(this.heading, this.rollTarget);
    const rollDelta = this.rollTarget - this.roll;
    const step = SWIM.rollRate * deltaSeconds;
    this.roll = Math.abs(rollDelta) <= step ? this.rollTarget : this.roll + Math.sign(rollDelta) * step;
  }

  apply(object3d) {
    // A játéksík y-tengelye lefelé mutat, a Three.js-é felfelé → a heading negálva.
    headingQuaternion.setFromAxisAngle(SCREEN_NORMAL, -this.heading);
    rollQuaternion.setFromAxisAngle(LONG_AXIS, this.roll);
    object3d.quaternion.multiplyQuaternions(headingQuaternion, rollQuaternion); // heading · roll
  }
}
```

**Miért helyes balra?** `heading = π`, `roll = π` mellett `Rz(π)·Rx(π) = Ry(π)`, vagyis a végeredmény egy 180°-os függőleges tengely körüli fordulat: a modell balra néz, a háta felül, a hasa alul, és nem tükrözött.

## Bekötés

```js
// WorldEntity.syncVisual()
if (this.orientation) this.orientation.apply(this.visual);
else this.visual.rotation.z = -this.rotation; // nem úszó entitások (hajó ringása, tárgyak)
```

```js
// PlayerEntity.update()
if (moveX !== 0) this.facingX = Math.sign(moveX);
const swimming = moveX !== 0 || moveY !== 0;
this.orientation.update(dt, swimming ? Math.atan2(moveY, moveX) : horizontalHeading(this.facingX));
// horizontalHeading = (facingX) => (facingX < 0 ? Math.PI : 0)
```

```js
// SharkEntity.update() – üldözés
heading = Math.atan2(player.y - this.y, player.x - this.x);
// járőrözés
heading = horizontalHeading(this.direction);
this.orientation.update(dt, heading);
```

```js
// SpearEntity – azonnal a lövés irányába
this.orientation = new SwimOrientation();
this.orientation.snap(angle);
```

A korábbi `scale.x = ±1` tükrözést (cápa) el kell távolítani, mert a tükrözött modell normáljai és animációja rossz.

## Ellenőrzés

- `npm test` → `tests/layout-and-orientation.test.js` („rolls belly-down…”, „swings the nose over the top…”).
- Böngészőben: tartsd a balra nyilat; kb. 0,35 mp alatt az orr felfelé ível át, a macska balra néz, a hátán a csíkok felül vannak.
