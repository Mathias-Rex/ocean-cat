# 01 – Scene-életciklus és bemeneti hibák

Négy kisebb hibajavítás. Mindegyik önálló, egyenként is elvégezhető.

---

## 1.1 A „Főmenü” gomb nem állította le a `Play` scene-t

**Tünet:** game over- vagy győzelem-képernyőről a főmenübe lépve a játék a háttérben tovább futott: a billentyűfigyelők élők maradtak (F2 a menüben is toastot dobott), a WebGL renderer nem szabadult fel.

**Ok:** a `returnMenu` akciót a `MenuScene` állította be, így a `this` a Menu scene volt. A Phaser `ScenePlugin.start(key)` mindig **a saját scene-jét** állítja le (`queueOp('stop', this.key)`), aztán elindítja a `key`-t. A Menu már le volt állítva, a `Play` futva maradt.

```js
// HIBÁS (régi MenuScene.create):
app.actions.returnMenu = () => this.scene.start("Menu"); // this = MenuScene → a Play nem áll le
```

**Megoldás:** az akciót mindig az a scene adja, amelyikből a gombot megnyomják. A `PlayScene` saját `returnMenu`-t regisztrál:

```js
// game/src/scenes/GameScenes.js – PlayScene.create()
bindUiActions(this, {
  // ...
  confirmQuit: () => this.scene.start("Menu"),
  returnMenu: () => this.scene.start("Menu"), // this = PlayScene → a Play leáll, cleanup() lefut
});
```

A tartós megoldás az akciók scene-hez kötése, lásd [02](02-app-context-and-ui-actions.md).

**Ellenőrzés (dev konzol):**

```js
const g = window.__oceanCatGame;
const s = g.scene.getScene("Play");
s.debug.godMode = false; s.damage(10, "teszt");                  // game over
document.querySelector("[data-action=return-menu]").click();
setTimeout(() => console.log(g.scene.isActive("Play"), g.scene.isActive("Menu")), 500); // false true
```

---

## 1.2 Beragadó irány ablakváltás után

**Tünet:** ha a játékos lenyomott nyíllal ablakot vált (Alt+Tab), visszatérve a macska magától úszik tovább.

**Ok:** fókuszvesztéskor a böngésző nem küld `keyup` eseményt.

**Megoldás:** `blur` és `visibilitychange` eseménynél minden tartott bemenet nullázódik. Ez most az `InputController` része:

```js
// game/src/systems/InputController.js
this.onBlur = () => this.release();
this.onVisibilityChange = () => {
  if (document.hidden) this.release();
};
window.addEventListener("blur", this.onBlur);
document.addEventListener("visibilitychange", this.onVisibilityChange);

release() {
  for (const intent of Object.keys(this.state)) this.state[intent] = false;
  this.firePressed = false;
  this.callbacks.onCollectReleased(); // a felvételi számláló is nullázódik
}

destroy() {
  window.removeEventListener("blur", this.onBlur);
  document.removeEventListener("visibilitychange", this.onVisibilityChange);
  // ...keydown/keyup eltávolítása is
}
```

**Buktató:** minden `addEventListener`-hez kell egy `removeEventListener` a scene leállításakor (`PlayScene.cleanup()` → `this.controls.destroy()`).

---

## 1.3 A buborékok geometriája nem szabadult fel

**Ok:** a `ThreeWorld.detachEntity` csak azokat a geometriákat szabadítja fel, amelyeken `userData.generatedGeometry = true` van. A buborék gömbjén ez hiányzott, így futamonként 24 geometria maradt a GPU-memóriában.

**Megoldás:**

```js
// game/src/entities/Actors.js – BubbleEntity
const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), new THREE.MeshBasicMaterial({ ... }));
mesh.userData.generatedGeometry = true; // ← ez hiányzott
scene.worldView.attachEntity(this, mesh);
```

**Szabály:** minden kódban létrehozott geometriára (`new THREE.*Geometry`) tedd rá a `generatedGeometry` jelölést. A GLB-ből klónozott geometriára **ne**, mert az a betöltött eredetivel közös.

---

## 1.4 Kivétel, amikor a lövedék eléri a hatótávot

**Tünet:** a szigonylövedék a hatótáv végén `TypeError: Cannot read properties of undefined (reading 'worldView')` hibát dobott.

**Ok:** a `SpearEntity.update()` meghívja a `this.destroy()`-t. A Phaser `GameObject.destroy()` ekkor `this.scene = undefined`-ra állít, a regiszter viszont ugyanabban a ciklusban még meghívta a `syncVisual()`-t, ami `this.scene.worldView`-t olvasott.

**Megoldás két lépésben:**

1. A regiszter kihagyja a frissítés közben megsemmisült entitást, és másolaton iterál (közben törlődhetnek elemek):

```js
// game/src/world/WorldObjectRegistry.js
update(deltaSeconds, deltaMs = deltaSeconds * 1000) {
  for (const object of [...this.objects]) {
    if (!object.active || object.destroyed) continue;
    object.update(deltaSeconds, deltaMs);
    if (!object.destroyed) object.syncVisual(); // ← megsemmisült entitásra nem hívjuk
  }
}
```

2. Az entitás a konstruktorban eltárolja a szolgáltatásokat, így nem függ a `this.scene`-től:

```js
// game/src/entities/WorldEntity.js – konstruktor
this.world = scene.worldView;            // ThreeWorld
this.collision = scene.collisionSystem;  // CollisionSystem
this.registry = scene.worldObjects;

destroy(fromScene = false) {
  if (this.destroyed) return;
  this.destroyed = true;
  this.active = false;
  this.registry?.unregister(this);
  this.collision?.detachDebug(this);
  this.world?.detachEntity(this);
  this.visual = null;
  super.destroy(fromScene); // ← csak a végén, mert ez törli a this.scene-t
}
```

**Ellenőrzés:**

```js
const s = window.__oceanCatGame.scene.getScene("Play");
s.state.coins = 500; s.buy("harpoon");
window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
for (let i = 0; i < 60; i++) s.update(0, 50); // nem dobhat kivételt
```
