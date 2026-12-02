# Változásnapló – `game/`

Ez a fájl a `game/` app változásait rögzíti időrendben. Minden bejegyzéshez tartozik egy részletes leírás ebben a mappában. A leírásokból egy kevésbé erős LLM vagy egy új fejlesztő is meg tudja ismételni, vagy tovább tudja vinni a munkát.

## v1.0 – az első játszható verzió

Az első verzió a VS Code-ba beépülő ChatGPT Codex modellel készült, a `spec/` dokumentumai és az `AGENTS.md` alapján. A játék működött, de nem, úgy ahogyan azt vártuk, és a kód szerkezetével nem voltunk elégedettek. Ilyen gond volt például a scene-életciklus hibája, a globális `window.oceanCatApp` objektum, a szétszórt felelősség, a beégetett hangolási számok és a spectől való eltérések.

## Refaktor – teljes átvizsgálás és átírás

A v1.0 után a szintén ingyenes Antigravity Claude Opus 4.6 modelljét használtuk. Először teljes architekturális átvizsgálást készített ([`review/game-architecture-review.md`](../../review/game-architecture-review.md)), majd ez alapján átírta a kódot. A változtatások témánként:

| # | Leírás | Változás |
|---|---|---|
| 01 | [01-scene-lifecycle-and-input-fixes.md](01-scene-lifecycle-and-input-fixes.md) | Javítva a főmenübe lépés, a beragadó billentyű, a buborék-memória és a lövedék-kivétel |
| 02 | [02-app-context-and-ui-actions.md](02-app-context-and-ui-actions.md) | Megszűnt a `window.oceanCatApp`; helyette `game.registry` és scene-enkénti UI-akciók |
| 03 | [03-systems-input-oxygen-shop.md](03-systems-input-oxygen-shop.md) | Új `InputController`, `OxygenSystem` és `Shop`; rögzített frissítési sorrend és dokkolás |
| 04 | [04-tuning-and-debug-mode.md](04-tuning-and-debug-mode.md) | A hangolás a `tuning.js`-be került; a debug mód szétválasztva |
| 05 | [05-model-scale-and-assets.md](05-model-scale-and-assets.md) | Méteres modellskála, mesh-összevonás, új assetek |
| 06 | [06-swim-orientation.md](06-swim-orientation.md) | Az úszók a haladási irányba fordulnak, hassal lefelé |
| 07 | [07-rotated-hitboxes-and-debug-outlines.md](07-rotated-hitboxes-and-debug-outlines.md) | Forgó hitbox; javítva az eltűnő debug-körvonal |
| 08 | [08-ocean-environment-camera-depth.md](08-ocean-environment-camera-depth.md) | Új kamera, tengerfenék, vízfelszín, ég, mélységi sötétedés, hajóringás |
| 09 | [09-seabed-decoration-layers.md](09-seabed-decoration-layers.md) | Tengerfenéki dekoráció: 2 elülső és 3 hátsó sík, sűrű elhelyezés, talajra ültetés, sötétítés, halványítás |
| 10 | [10-pause-menu-and-settings.md](10-pause-menu-and-settings.md) | Új szünetmenü: beállítások, újraindítás, kilépés-megerősítés |
| 11 | [11-gameplay-spec-alignment.md](11-gameplay-spec-alignment.md) | Spec szerinti játékmenet: hajó középen, folyamatos célzás, nehézség, harapás, háló tartalma |
| 12 | [12-i18n.md](12-i18n.md) | A szövegek szótárba kerültek, ékezetekkel |
| 13 | [13-accessibility.md](13-accessibility.md) | Hozzáférhetőség: dialógusok, fókusz, Tab-csapda, Escape |
| 14 | [14-tooling-lint-format-test.md](14-tooling-lint-format-test.md) | Új eszközök: ESLint, Prettier, Vitest |
| 15 | [15-remaining-work.md](15-remaining-work.md) | **Hátralévő munka** megvalósítási tervvel és kódmintákkal |

## A refaktor utáni javítások és új funkciók

| # | Leírás | Változás |
|---|---|---|
| 16 | [16-pause-resume-fix.md](16-pause-resume-fix.md) | Javítva: a „Folytatás” nem zárta be a szünetpanelt |
| 17 | [17-baked-static-models.md](17-baked-static-models.md) | A statikus modellek egyetlen mesh-be sütve (teljesítmény) |
| 18 | [18-pickup-progress-popup.md](18-pickup-progress-popup.md) | A felvételi számláló sikeres felvétel után eltűnik |
| 20 | [20-cat-surface-limit.md](20-cat-surface-limit.md) | Javítva: a macska nem repülhet ki a vízből |
| 21 | [21-enemy-spawn-safe-zone.md](21-enemy-spawn-safe-zone.md) | Javítva: nincs ellenség a kezdő képernyőn |
| 22 | [22-dock-panel-compact.md](22-dock-panel-compact.md) | Javítva: a kereskedési menü görgetés nélkül, kisebb margókkal fér el |
| 23 | [23-menu-live-ocean.md](23-menu-live-ocean.md) | Élő tenger a főmenü mögött (hajó, cápák, macska nélkül); új játékkor minden újonnan jön létre |
| 24 | [24-guide-modal-compact.md](24-guide-modal-compact.md) | Javítva: a rövid útmutató szélesebb, kéthasábos, görgetés nélkül fér el |
| 25 | [25-wiki-page.md](25-wiki-page.md) | Új wiki oldal (`wiki.html`): az összes játékmodell 3D-ben, többoldalas Vite build, menülink, stílusos scrollbar |
| 26 | [26-cat-model-blended-body.md](26-cat-model-blended-body.md) | A játékbeli macska teste egybefüggő, az akváriumnyílás és a gallér a nyakhoz illeszkedik |

## A részletes leírások szerkezete

Mielőtt egy változtatást megismételsz vagy továbbviszel, olvasd el az `AGENTS.md`-t és a releváns `spec/` fájlt. **A spec a viselkedés forrása.** Ha a kód és a spec eltér, előbb a specet kell egyeztetni.

Minden leírás azonos szerkezetű:

- **Probléma / cél:** mit kellett megoldani;
- **Ok:** miért volt rossz (ha hiba volt);
- **Megoldás lépésről lépésre:** konkrét fájlok és függvények;
- **Kódminta:** a lényeges kód, bemásolható formában;
- **Ellenőrzés:** hogyan győződj meg róla, hogy működik;
- **Buktatók:** amit könnyű elrontani.

Minden változtatás után futtasd az ellenőrző parancsokat (lent).

## Architektúra egy képben

```
index.html
 ├─ #world-canvas   ← Three.js renderer (ThreeWorld) – az egyetlen rajzoló
 ├─ #depth-shade    ← mélységi sötétítés (CSS radial-gradient, ThreeWorld állítja)
 ├─ #damage-flash   ← piros villanás sérüléskor (GameUi.flashDamage)
 ├─ #ui-root        ← GameUi (DOM-sablonok, TEXT szótárból)
 └─ #phaser-runtime ← Phaser HEADLESS: csak scene-életciklus és game loop

main.js → app = { models, loadFailures, audio, ui, loadAssets }

MenuScene és PlayScene → buildOceanStage(): ThreeWorld, regiszter, ütközés, környezet,
        dekorációk, hajó, buborékok (scene-enként új példány; leállításkor destroyOceanStage)
        Menu: + 3 járőröző cápa, macska nélkül · Play: + macska, szemét, ellenségek
        → game.registry.set("app", app)

PlayScene.update (fix sorrend):
  idő → OxygenSystem → WorldObjectRegistry.update (entitások + syncVisual)
      → lövés → CollisionSystem → dokkolás → fenyegetés → HUD → kamera
      → ThreeWorld.update (mélység, környezet, animációk, villanások, render)
```

## Ellenőrző parancsok

```sh
cd game
npm run lint          # ESLint
npm run format:check  # Prettier
npm test              # Vitest (tiszta logika)
npm run build         # Vite build (ezt futtatja a GitHub Pages workflow is)
npm run dev           # böngészős ellenőrzéshez
```

A dev szerveren a `window.__oceanCatGame` a Phaser `Game` példány (csak `import.meta.env.DEV` alatt). Példa a konzolból:

```js
const s = window.__oceanCatGame.scene.getScene("Play");
s.player.x = 1500; s.player.y = 1250;          // macska a mélybe
for (let i = 0; i < 60; i++) s.update(0, 16);  // 60 képkocka kézi léptetése
```

## Fontos konvenciók

- Koordináták: a játéksík pixelben, **y lefelé nő**. A Three.js-ben y felfelé nő; az átváltás egyetlen helyen van: `ThreeWorld.toWorld(x, y, z)`.
- Szögek: képernyő-radián, `0` = jobbra, `+π/2` = lefelé. Three.js-be átadva **negálni kell** (`rotation.z = -angle`).
- Méretek: `PIXELS_PER_METER = 120`; a modellek méteres célmérete a `MODEL_SPECS`-ben van.
- Minden felhasználói szöveg a `src/i18n/hu.js`-ben van.
- Új hangolási szám a `src/config/tuning.js`-be kerül, nem a kódba.
