# 22 – A hajónál nyíló kereskedési menü görgetés nélkül

## Tünet

A hajó kereskedési (dokk) menüje kisebb képernyőn görgethető volt, és nagyok voltak a belső és külső margók.

## Ok

A `.dock-panel` `max-height: 94%` és `overflow: auto` beállítással futott, 25 px-es belső margóval és 2rem-es címmel. A fejlesztések két oszlopban, három sorban álltak, és a takaró réteg (`.dock-scrim`) a képernyők közös `clamp(16px, 4vw, 50px)` margóját kapta. Kisebb játéktér-magasságon ez nem fért el.

## Megoldás (csak CSS: `game/src/styles/game.css`)

- A panel nem görget (`overflow: hidden`), és a teljes magasságot használhatja (`max-height: 100%`).
- A takaró réteg saját, kis margót kap.
- Kisebb belső margók, címsor és rések.
- A fejlesztések **három** oszlopban állnak (mobilon kettőben), így az öt fejlesztés két sorba fér.

```css
/* Trade (dock) panel: compact so it fits the stage without scrolling. */
.dock-scrim {
  padding: 8px;                 /* felülírja a .screen/.dock-scrim/.pause-scrim közös clamp() margóját */
}
.dock-panel {
  width: min(900px, 100%);
  max-height: 100%;
  overflow: hidden;             /* korábban: max-height: 94%; overflow: auto */
  padding: 14px 18px;           /* korábban: 25px */
  /* ...keret, háttér, árnyék változatlan... */
}
.dock-header h2 { font: 700 1.45rem "Space Grotesk"; margin: 2px 0; }   /* korábban 2rem, 8px 0 */
.dock-header p { margin: 0; font-size: 0.8rem; }
.dock-oxygen b { display: block; font: 700 1.15rem "Space Grotesk"; margin: 2px 0 4px; }
.dock-summary { /* flex, space-between, felső/alsó keret */ gap: 8px; margin-top: 8px; padding: 7px 0; font-size: 0.78rem; }
.trade-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 5px 0; }
.trade-row p { margin: 2px 0; font-size: 0.85rem; }
.dock-panel .primary-button { margin-top: 0; padding: 9px 14px; }
.shop-title { margin: 6px 0; }
.shop-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }  /* korábban 2 oszlop, 9px */
.shop-item { gap: 8px; padding: 8px 10px; border-radius: 10px; }                 /* korábban 12px */
.shop-item strong { font-size: 0.85rem; }
.shop-item p { font-size: 0.72rem; margin: 2px 0 0; }
.shop-item button { white-space: nowrap; padding: 7px 9px; font-size: 0.72rem; }
.dock-footer { gap: 12px; margin-top: 8px; font-size: 0.72rem; }

@media (max-width: 700px) {
  .shop-grid { grid-template-columns: repeat(2, 1fr); } /* korábban 1 oszlop */
  .dock-panel { padding: 10px 12px; }
}
```

**Buktató:** az `overflow: hidden` miatt, ha később új sor kerül a panelbe, nem jelenik meg görgetősáv, hanem a tartalom levágódik. Új elem hozzáadása után futtasd az alábbi ellenőrzést.

## Ellenőrzés (dev konzol)

```js
const s = window.__oceanCatGame.scene.getScene("Play");
s.player.x = 1960; s.player.y = 210; s.dockLock = false;      // a macska a hajó hitboxánál
for (let i = 0; i < 3; i++) s.update(0, 16);                   // megnyílik a kereskedési menü
const panel = document.querySelector(".dock-panel");
const stage = document.querySelector("#game-stage");
for (const height of ["", "560px", "480px"]) {
  stage.style.height = height;
  console.log(height || "normál", panel.scrollHeight <= panel.clientHeight + 1); // mindháromnál true
}
stage.style.height = "";
```

Mért eredmény: a panel 428 px magas, és 857, 560 és 480 px-es játéktérben is görgetés nélkül elfér.
