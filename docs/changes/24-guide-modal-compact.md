# 24 – A rövid útmutató szélesebb, és nem görget

## Tünet

A főmenü „Rövid útmutató” panelje keskeny volt (440 px, mint a menükártya), a hat lépés egymás alatt állt, és kisebb képernyőn a panel görgetett (`max-height: 90%; overflow: auto`).

## Megoldás (csak CSS: `game/src/styles/game.css`)

- A panel 860 px széles (kisebb képernyőn a teljes szélesség).
- A lépések két hasábban állnak, mobilon egyben.
- Kisebb betűméret, sorköz és margók; nincs görgetés.

```css
/* Short guide: wide, two-column steps, fits the stage without scrolling. */
.guide-card {
  width: min(860px, 100%);      /* a .menu-card 440 px-ét írja felül (később áll a fájlban) */
  max-height: 100%;
  overflow: hidden;             /* korábban: max-height: 90%; overflow: auto */
  padding: 18px 24px;
}
.guide-card h2 { font-size: 1.5rem; margin: 4px 0 10px; }
.guide-card ol {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  column-gap: 28px;
  row-gap: 6px;
  margin: 0 0 10px;
  padding-left: 20px;
}
.guide-card li { padding: 2px 0; color: #d5e9e9; font-size: 0.86rem; line-height: 1.4; }
.guide-card .settings-note { padding: 8px 12px; font-size: 0.8rem; }
.guide-card .primary-button { margin-top: 10px; padding: 10px 18px; }

@media (max-width: 700px) {
  .guide-card ol { grid-template-columns: 1fr; }
}
```

A rácsos `<ol>` sorfolytonosan számoz (1–2, 3–4, 5–6), a sorszámok a lista elemeiből jönnek, ezért helyesek maradnak.

**Buktató:** az `overflow: hidden` miatt egy új lépés vagy hosszabb szöveg levágódhat. A `hu.js` `guide.steps` módosítása után futtasd az alábbi ellenőrzést.

## Ellenőrzés (dev konzol, főmenüben)

```js
document.querySelector("[data-action=open-guide]").click();
const card = document.querySelector(".guide-card");
const stage = document.querySelector("#game-stage");
for (const height of ["", "560px", "480px"]) {
  stage.style.height = height;
  console.log(height || "normál", card.clientWidth, card.scrollHeight <= card.clientHeight + 1);
}
stage.style.height = "";
```

Mért eredmény: 858 × 356 px, és 857, 560 és 480 px-es játéktérben is görgetés nélkül elfér.
