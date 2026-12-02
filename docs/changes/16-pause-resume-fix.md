# 16 – A szünetmenü „Folytatás” gombja nem zárta be a panelt

## Tünet

Szünetben a **Folytatás** gombra kattintva (vagy Escape-pel) a szünetpanel kint maradt. Úgy tűnt, mintha a gomb nem működne, pedig a játék a háttérben már futott tovább: a panel eltakarta.

## Ok

A szünetpanel (`.pause-scrim`) nem cseréli le a HUD-ot, hanem **rárakódik**:

```js
// GameUi.showPause()
this.root.insertAdjacentHTML("beforeend", `<div class="pause-scrim">…</div>`);
```

Folytatáskor a scene ezt hívta:

```js
// PlayScene
closePause() {
  if (!this.paused) return;
  this.paused = false;          // ← a játék tényleg folytatódik
  this.ui.showHud(this.state);  // ← de ez csak a HUD-ot frissíti
}
```

A `showHud` pedig csak akkor rajzolja újra a gyökeret, ha nincs HUD, vagy megváltozott a billentyűkiosztás. Szünetben a HUD megvan, ezért a `showHud` csak a számokat frissítette, a `.pause-scrim` réteget senki nem vette le. A hiba már a review előtti kódban is megvolt; az [10](10-pause-menu-and-settings.md)-es ellenőrzés csak a `paused` jelzőt nézte, a panel eltűnését nem.

## Megoldás

A `GameUi` kapott egy `hidePause()` metódust, és a `showHud` mindig ezzel kezd. Így a HUD-ra visszatérés útvonalától függetlenül (Folytatás gomb, Escape, hajó-menü bezárása) a szünetréteg biztosan eltűnik.

```js
// game/src/ui/GameUi.js

showHud(state) {
  // A szünetréteg a HUD fölött van; a HUD-ra visszatérve el kell tüntetni.
  this.hidePause();
  const hud = this.root.querySelector(".hud");
  if (!hud || hud.dataset.controls !== state.controls) this.render("hud", this.hudHtml(state));
  this.view = "hud";
  // ...
}

/** Leveszi a szünetréteget (ha van), hogy alatta a HUD újra látható és kattintható legyen. */
hidePause() {
  if (!this.pauseView && !this.root.querySelector(".pause-scrim")) return; // gyors kilépés minden képkockán
  this.root.querySelector(".pause-scrim")?.remove();
  this.pauseView = null;
}
```

Miért a `showHud`-ban és nem csak a `closePause`-ban? A `showHud` az egyetlen belépési pont, amely a „játék fut, HUD látszik” állapotot jelenti. Ha egy későbbi kód máshonnan tér vissza a HUD-ra, a hiba így sem jöhet vissza. A gyors kilépés miatt a képkockánkénti hívás gyakorlatilag ingyenes.

## Ellenőrzés (dev konzol)

```js
const s = window.__oceanCatGame.scene.getScene("Play");
const esc = () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));
const scrim = () => Boolean(document.querySelector(".pause-scrim"));

document.querySelector("[data-action=pause]").click();
document.querySelector("[data-action=resume]").click();
console.log(s.paused, scrim());            // false false   (Folytatás gomb)

esc(); esc();
console.log(s.paused, scrim());            // false false   (Escape → szünet → Escape → folytatás)

esc(); document.querySelector("[data-action=open-settings]").click(); esc();
console.log(s.paused, s.ui.pauseView);     // true "main"   (beállításokból vissza a szünet főnézetre)
esc();
console.log(s.paused, scrim());            // false false
```

**Tanulság a teszteléshez:** UI-hibánál ne csak az állapotjelzőt (`paused`) nézd, hanem azt is, amit a játékos lát: itt azt, hogy a `.pause-scrim` eltűnt-e a DOM-ból.

## Érintett fájlok

- `game/src/ui/GameUi.js`: `showHud()` és az új `hidePause()`.
