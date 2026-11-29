# Változásnapló és munkautasítások – `game/`

Ez a mappa az architekturális review (`review/game-architecture-review.md`) után a `game/` appon végzett összes kódváltoztatást dokumentálja. Minden fájl egy témát fed le, és úgy készült, hogy egy kevésbé erős LLM (vagy egy új fejlesztő) **csak ebből** is meg tudja ismételni vagy tovább tudja vinni a munkát.

## Hogyan használd

1. Olvasd el az `AGENTS.md`-t és a releváns `spec/` fájlt. **A spec a viselkedés forrása**; ha a kód és a spec eltér, előbb a specet kell egyeztetni.
2. Válaszd ki a témát az alábbi táblázatból. Minden fájl azonos szerkezetű:
   - **Probléma / cél:** mit kellett megoldani;
   - **Ok:** miért volt rossz (ha hiba volt);
   - **Megoldás lépésről lépésre:** konkrét fájlok és függvények;
   - **Kódminta:** a lényeges kód, bemásolható formában;
   - **Ellenőrzés:** hogyan győződj meg róla, hogy működik;
   - **Buktatók:** amit könnyű elrontani.
3. Minden változtatás után futtasd az ellenőrző parancsokat (lent).

## Témák

| # | Fájl | Tartalom |
|---|---|---|
| 01 | [01-scene-lifecycle-and-input-fixes.md](01-scene-lifecycle-and-input-fixes.md) | Főmenübe lépés, beragadó billentyű, buborék-memória, lövedék-kivétel |
| 02 | [02-app-context-and-ui-actions.md](02-app-context-and-ui-actions.md) | `window.oceanCatApp` megszüntetése, `game.registry`, scene-enkénti UI-akciók |
| 03 | [03-systems-input-oxygen-shop.md](03-systems-input-oxygen-shop.md) | `InputController`, `OxygenSystem`, `Shop`, frissítési sorrend, dokkolás |
| 04 | [04-tuning-and-debug-mode.md](04-tuning-and-debug-mode.md) | Hangolás a `tuning.js`-ben, a debug mód szétválasztása |
| 05 | [05-model-scale-and-assets.md](05-model-scale-and-assets.md) | Méteres modellskála, mesh-összevonás, assetek |
| 06 | [06-swim-orientation.md](06-swim-orientation.md) | Úszók forgása: haladási irány és hassal lefelé |
| 07 | [07-rotated-hitboxes-and-debug-outlines.md](07-rotated-hitboxes-and-debug-outlines.md) | Forgó hitbox, eltűnő debug-körvonal |
| 08 | [08-ocean-environment-camera-depth.md](08-ocean-environment-camera-depth.md) | Kamera, tengerfenék, vízfelszín, ég, mélységi sötétedés, hajó ringása |
| 09 | [09-seabed-decoration-layers.md](09-seabed-decoration-layers.md) | Tengerfenéki dekoráció: 2 elülső + 3 hátsó sík, sűrű elhelyezés, méret, talajra ültetés, sötétítés, halványítás |
| 10 | [10-pause-menu-and-settings.md](10-pause-menu-and-settings.md) | Szünetmenü: beállítások, újraindítás, kilépés-megerősítés |
| 11 | [11-gameplay-spec-alignment.md](11-gameplay-spec-alignment.md) | Hajó középen, folyamatos célzás, nehézség, harapás, háló tartalma |
| 12 | [12-i18n.md](12-i18n.md) | Szövegek szótárban, ékezetekkel |
| 13 | [13-accessibility.md](13-accessibility.md) | Dialógusok, fókusz, Tab-csapda, Escape |
| 14 | [14-tooling-lint-format-test.md](14-tooling-lint-format-test.md) | ESLint, Prettier, Vitest |
| 15 | [15-remaining-work.md](15-remaining-work.md) | **Ami még hátravan**, megvalósítási tervvel és kódmintákkal |
| 16 | [16-pause-resume-fix.md](16-pause-resume-fix.md) | Javítás: a „Folytatás” nem zárta be a szünetpanelt |
| 17 | [17-baked-static-models.md](17-baked-static-models.md) | Statikus modellek egyetlen mesh-be sütve (teljesítmény) |
| 18 | [18-pickup-progress-popup.md](18-pickup-progress-popup.md) | A felvételi számláló sikeres felvétel után eltűnik |
| 20 | [20-cat-surface-limit.md](20-cat-surface-limit.md) | Javítás: a macska nem repülhet ki a vízből |
| 21 | [21-enemy-spawn-safe-zone.md](21-enemy-spawn-safe-zone.md) | Javítás: nincs ellenség a kezdő képernyőn |
| 22 | [22-dock-panel-compact.md](22-dock-panel-compact.md) | Javítás: a kereskedési menü görgetés nélkül, kisebb margókkal |
| 23 | [23-menu-live-ocean.md](23-menu-live-ocean.md) | Élő tenger a főmenü mögött (hajó, cápák, macska nélkül); új játékkor minden újonnan jön létre |
| 24 | [24-guide-modal-compact.md](24-guide-modal-compact.md) | Javítás: a rövid útmutató szélesebb, kéthasábos, görgetés nélkül |
| 25 | [25-wiki-page.md](25-wiki-page.md) | Wiki oldal (`wiki.html`): az összes játékmodell 3D-ben, többoldalas Vite build, menü-link, stílusos scrollbar |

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
