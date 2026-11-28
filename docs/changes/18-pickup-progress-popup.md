# 18 – A felvételi számláló sikeres felvétel után eltűnik

## Tünet

Sikeres felvétel után a kis „Gyűjtés: …” számlálóablak 100%-on a képernyőn maradt, amíg a játékos el nem engedte az `E` gombot. Ha a közelben egy másik tárgy is volt, a számlálás elengedés nélkül azonnal újraindult rajta.

## Ok

A `PlayerEntity.update` két ága nem fedett le minden esetet:

```js
// HIBÁS
if (collecting && this.pickupTarget) {
  // számlál, mutatja a számlálót, 2 mp után felvesz
} else if (!collecting) {
  // nullázza és elrejti a számlálót
}
// collecting === true és pickupTarget === null (a felvett tárgy már eltűnt) → egyik ág sem fut,
// a számláló 100%-on marad.
```

A felvétel után semmi nem akadályozta meg, hogy a még lenyomott `E` egy közeli másik tárgyon újrakezdje a számlálást. A spec (`szemet.md`) szerint minden tárgyhoz új nyomva tartás kell.

## Megoldás

1. Egy `collectLocked` jelző sikeres felvétel után zárol, és csak az `E` elengedésekor oldódik.
2. Minden olyan esetben, amikor nem számlálunk, a számláló rejtve van.
3. A felvétel pillanatában azonnal elrejtjük a számlálót.

```js
// game/src/entities/Actors.js – PlayerEntity

// konstruktor
this.pickupMs = 0;
this.collectLocked = false;

// update()
const collecting = input.collect;
// Felvétel után az E-t el kell engedni, mielőtt a következő tárgyat fel lehetne venni.
if (!collecting) this.collectLocked = false;
if (collecting && this.pickupTarget && !this.collectLocked) {
  this.pickupMs += deltaMs;
  scene.ui.setPickupProgress(this.pickupMs / PLAYER.pickupHoldMs, this.pickupTarget.definition.name);
  if (this.pickupMs >= PLAYER.pickupHoldMs) this.collectPickup();
} else {
  // Nincs gyűjtés, nincs célpont, vagy az E elengedésére várunk: a számláló rejtve.
  this.pickupMs = 0;
  scene.ui.setPickupProgress(0, "");
}

collectPickup() {
  const pickup = this.pickupTarget;
  if (!pickup?.active) return;
  this.scene.collect(pickup);
  this.pickupMs = 0;
  this.pickupTarget = null;
  this.collectLocked = true;
  // A számláló a sikeres felvétel pillanatában eltűnik, akkor is, ha az E még le van nyomva.
  this.scene.ui.setPickupProgress(0, "");
}
```

A `GameUi.setPickupProgress(0, "")` a meglévő elemet `hidden`-re állítja, ha pedig még nincs ilyen elem, azonnal visszatér. Ezért a képkockánkénti hívás olcsó.

A mozgás nem változott: amíg az `E` le van nyomva, a macska nem mozog (spec), a felvétel után sem.

## Ellenőrzés (dev konzol)

A zacskó a (640, 310), a doboz az (1160, 530) pontban van.

```js
const s = window.__oceanCatGame.scene.getScene("Play");
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
const popup = () => { const n = document.querySelector("#pickup-progress"); return n ? (n.hidden ? "hidden" : "visible") : "none"; };
const step = (n) => { for (let i = 0; i < n; i++) s.update(0, 16); };

s.player.x = 640; s.player.y = 320; step(2);
key("keydown", "KeyE"); step(60);  console.log(popup());                          // "visible" (~48%)
step(80);                          console.log(s.state.cargo.length, popup());    // 1 "hidden"
s.player.x = 1160; s.player.y = 540; step(140);
console.log(s.state.cargo.length, popup());                                       // 1 "hidden" (E még nyomva)
key("keyup", "KeyE"); step(2); key("keydown", "KeyE"); step(140);
console.log(s.state.cargo.length);                                                // 2
key("keyup", "KeyE");
```

## Érintett fájlok

- `game/src/entities/Actors.js` (`PlayerEntity`)
- `spec/szemet.md`: a töltésjelző felvétel után azonnal eltűnik, a következő tárgyhoz el kell engedni az `E`-t.
