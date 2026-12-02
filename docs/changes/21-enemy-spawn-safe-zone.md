# 21 – Nincs ellenség a kezdő képernyőn

## Tünet

Indításkor cápák jelenhettek meg közvetlenül a macska mellett, így a játékosnak esélye sem volt.

## Ok

1. A korábbi szabály (spec/enemy.md) szerint az első cápa **szándékosan** a kezdő képernyőn jelent meg. A hajó átkerült a középső képernyőre ([11](11-gameplay-spec-alignment.md)), de az első cápa helyét egy rögzített arány adta, így közel került a kezdőponthoz.
2. A többi cápa a teljes pályán véletlenszerűen jelent meg, a kezdő képernyőt is beleértve.

## Új szabály (spec/enemy.md)

A kezdő képernyőn (a felső sor középső képernyője, ahol a hajó van) és egy 200 egységes biztonsági sávban körülötte **semmilyen** ellenség nem jelenik meg; a cápák és a tengeri sünök ezen kívül oszlanak el.

## Megoldás

A spawn-logika tiszta modulba került (`game/src/world/enemySpawns.js`), így tesztelhető. A scene csak meghívja:

```js
// game/src/config/tuning.js – ENEMY
spawnSafeMargin: 200,
```

```js
// game/src/world/enemySpawns.js
export function spawnSafeZone() {
  const margin = ENEMY.spawnSafeMargin;
  return {
    left: BOAT.x - VIEW.width / 2 - margin,
    right: BOAT.x + VIEW.width / 2 + margin,
    top: 0,
    bottom: VIEW.height + margin,
  };
}

export function isInSafeZone(x, y, zone = spawnSafeZone()) {
  return x >= zone.left && x <= zone.right && y >= zone.top && y <= zone.bottom;
}

/** Cápák: bárhol a biztonsági zónán kívül, a mélyebb pontok valószínűbbek. */
export function sharkSpawnPoints(count, random = Math.random) {
  const zone = spawnSafeZone();
  const points = [];
  for (let i = 0; i < count; i += 1) {
    let point = null;
    for (let attempt = 0; attempt < 200 && !point; attempt += 1) {
      const x = WORLD.edgePadding + 100 + random() * (WORLD.width - 2 * (WORLD.edgePadding + 100));
      const depth = Math.pow(random(), 0.62);                 // mélyebb = valószínűbb
      const y = WORLD.surfaceY + 90 + depth * (WORLD.seabedY - WORLD.surfaceY - 120);
      if (!isInSafeZone(x, y, zone)) point = { x, y };        // a zónán belüli pontot eldobjuk
    }
    points.push(point ?? { x: WORLD.width - 200, y: WORLD.seabedY - 120 }); // gyakorlatilag elérhetetlen tartalék
  }
  return points;
}

/** Sünök a tengerfenéken; csak akkor számít a zóna, ha az a fenékig ér. */
export function urchinSpawnXs(count, random = Math.random) {
  const zone = spawnSafeZone();
  const urchinY = WORLD.seabedY - ENEMY.urchin.seabedOffset;
  const xs = [];
  for (let i = 0; i < count; i += 1) {
    let x = 160 + random() * (WORLD.width - 320);
    for (let attempt = 0; attempt < 200 && isInSafeZone(x, urchinY, zone); attempt += 1) {
      x = 160 + random() * (WORLD.width - 320);
    }
    xs.push(x);
  }
  return xs;
}
```

```js
// game/src/scenes/GameScenes.js – PlayScene
spawnEnemies() {
  const count = DIFFICULTIES[this.state.difficulty];
  for (const point of sharkSpawnPoints(count.sharks)) this.sharks.push(new SharkEntity(this, point.x, point.y));
  for (const x of urchinSpawnXs(count.urchins)) this.urchins.push(new UrchinEntity(this, x));
}
```

A biztonsági zóna a kezdő képernyőnél nagyobb (`+200`). Így a zóna szélén megjelenő cápa is kb. 840 px-re van a kezdőponttól, jóval az észlelési sugáron (310) kívül. A cápák járőrözés közben később beúszhatnak a kezdő képernyőre; ez rendes játékmenet.

## Ellenőrzés

- `npm test` → `tests/enemy-spawns.test.js`: a zóna a hajó körüli képernyőt fedi a sávval együtt; öt seeddel 8 cápa és 10 sün közül egyik sem esik a zónába, és a cápák a felszín és a fenék között vannak.
- Böngészőben nehéz fokozaton: a kezdéskor egyetlen ellenség sem látszik; a legközelebbi cápa kb. 1 300 px-re volt.

## Érintett fájlok

- `game/src/world/enemySpawns.js` (új), `game/src/scenes/GameScenes.js`, `game/src/config/tuning.js`
- `game/tests/enemy-spawns.test.js` (új)
- `spec/enemy.md`
