# 07 – Forgó hitboxok és a debug-körvonalak

## 7.1 Hitbox nélkül látszó cápák (debug módban)

**Tünet:** F2 debug módban egyes cápák körül nem volt hitbox-körvonal.

**Ok:** a körvonal geometriáját minden képkockán a világkoordinátákba írtuk át (`geometry.setFromPoints`). A Three.js ilyenkor nem számolja újra a `boundingSphere`-t, az a spawn helyén maradt. Amint a cápa elúszott onnan, a frustum culling a régi gömb alapján láthatatlannak ítélte a körvonalat.

**Megoldás:** a körvonalat **egyszer**, az origó körül építjük fel, és képkockánként csak a `position` és a `rotation.z` változik. A befoglaló gömb így mindig a helyén van.

```js
// game/src/systems/CollisionSystem.js
function makeOutline(hitbox, color) {
  const { rx, ry } = extents(hitbox);
  const points = [];
  for (let i = 0; i < 48; i += 1) {
    const angle = (i / 48) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(angle) * rx, -Math.sin(angle) * ry, 0)); // y lefelé → negálva
  }
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, fog: false });
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), material);
  line.renderOrder = 10000;
  line.userData.hitboxKey = `${hitbox.type}:${rx}:${ry}`; // ha a méret változik, újraépítjük
  return line;
}

syncDebug(entity) {
  if (!this.showHitboxes || !entity.hitbox || !entity.active) { this.detachDebug(entity); return; }
  const { rx, ry } = extents(entity.hitbox);
  if (entity.debugShape?.userData.hitboxKey !== `${entity.hitbox.type}:${rx}:${ry}`) {
    this.detachDebug(entity);
    entity.debugShape = makeOutline(entity.hitbox, entity.debugColor ?? 0x5af1c0);
    this.worldView.scene3d.add(entity.debugShape);
  }
  const pose = hitboxPose(entity);
  const mapped = this.worldView.toWorld(pose.x, pose.y, 4);
  entity.debugShape.position.set(mapped.x, mapped.y, mapped.z);
  entity.debugShape.rotation.z = -pose.angle; // képernyőszög → Three.js szög
}
```

**Általános szabály:** ha egy geometria csúcsait képkockánként írod, hívd meg a `geometry.computeBoundingSphere()`-t, vagy (jobb) mozgasd az objektumot a `position`-nel.

## 7.2 A hitbox a modellel együtt fordul

**Követelmény:** a hitbox a képernyőre merőleges tengely körül fordul a modellel; a függőlegesen úszó macska ellipszise is függőleges.

### A hitbox szöge és tükrözése az entitásból jön

```js
// game/src/entities/WorldEntity.js
get hitboxAngle() {
  return this.orientation ? this.orientation.heading : this.rotation; // úszó: heading; hajó: ringás
}

get hitboxMirrored() {
  // Balra fordult (roll = π) úszónál a függőleges offset előjele megfordul.
  return this.orientation ? Math.cos(this.orientation.roll) < 0 : false;
}
```

### A hitbox világpozíciója (`hitboxPose`)

```js
export function hitboxPose(entity) {
  const hitbox = entity.hitbox;
  const angle = entity.hitboxAngle ?? 0;
  const offsetX = hitbox.offsetX ?? 0;
  const offsetY = (hitbox.offsetY ?? 0) * (entity.hitboxMirrored ? -1 : 1);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: entity.x + offsetX * cos - offsetY * sin, // az offset is a modellel forog
    y: entity.y + offsetX * sin + offsetY * cos,
    angle, cos, sin, ...extents(hitbox),
  };
}
```

### Elforgatott ellipszisek ütközése

Két elforgatott ellipszis pontos metszése bonyolult. A gyakorlati közelítés, sorrendben:
1. **gyors elutasítás:** ha a középpontok távolsága nagyobb a két legnagyobb sugár összegénél, nincs ütközés;
2. **két kör:** pontos képlet;
3. egyébként: az egyik középpontja a másikban van-e, **vagy** az egyik peremének 32 mintapontja közül valamelyik a másikban van-e (mindkét irányban).

```js
function insideEllipse(x, y, pose) {
  const dx = x - pose.x;
  const dy = y - pose.y;
  const localX = dx * pose.cos + dy * pose.sin;   // visszaforgatás az ellipszis saját keretébe
  const localY = -dx * pose.sin + dy * pose.cos;
  return (localX * localX) / (pose.rx * pose.rx) + (localY * localY) / (pose.ry * pose.ry) <= 1;
}

function boundaryTouches(pose, other) {
  for (let i = 0; i < 32; i += 1) {
    const t = (i / 32) * Math.PI * 2;
    const localX = Math.cos(t) * pose.rx;
    const localY = Math.sin(t) * pose.ry;
    if (insideEllipse(pose.x + localX * pose.cos - localY * pose.sin, pose.y + localX * pose.sin + localY * pose.cos, other)) return true;
  }
  return false;
}

export function hitboxesOverlap(a, b) {
  if (!a?.hitbox || !b?.hitbox) return false;
  const pa = hitboxPose(a);
  const pb = hitboxPose(b);
  const dx = pa.x - pb.x;
  const dy = pa.y - pb.y;
  const reach = Math.max(pa.rx, pa.ry) + Math.max(pb.rx, pb.ry);
  if (dx * dx + dy * dy > reach * reach) return false;
  if (a.hitbox.type === "circle" && b.hitbox.type === "circle") {
    const radius = pa.rx + pb.rx;
    return dx * dx + dy * dy <= radius * radius;
  }
  return insideEllipse(pa.x, pa.y, pb) || insideEllipse(pb.x, pb.y, pa) || boundaryTouches(pa, pb) || boundaryTouches(pb, pa);
}
```

**Ismert korlát:** a mintavételezés miatt a mintapontok közötti távolságnál vékonyabb, súrlódó érintkezés kimaradhat. A játékban ez legfeljebb 1–2 px-es érintkezést jelent.

## Ellenőrzés

- `npm test` → `tests/collision.test.js` (vízszintes és függőleges macska, keresztben álló ellipszisek, körök, offset forgatása).
- Böngészőben F2: a felfelé úszó macska körvonala függőleges, a cápák körvonala minden helyzetben látszik.
