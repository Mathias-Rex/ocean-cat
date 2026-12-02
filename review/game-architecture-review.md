# Architekturális review – `game/`

- **Dátum:** 2026-11-28
- **Vizsgált állapot:** `main` @ `d44df4e` (tiszta munkakönyvtár)
- **Hatókör:** `game/` (Vite + Phaser 3.90 + Three.js 0.179), összevetve a `spec/` dokumentumaival és az `AGENTS.md` szabályaival
- **Módszer:** statikus kódolvasás (az összes `game/src` fájl), a Phaser 3.90 scene-kezelés forrásának ellenőrzése. A játékot nem futtattam, buildet és teszteket nem indítottam.

> **Frissítés (2026-11-28):** a 6. fejezet 1. lépése javítva: a `Play` scene saját `returnMenu` akciója (3.1), a buborékgeometria felszabadítása (5.) és az input nullázása `blur`/`visibilitychange` eseménynél (3.9).
>
> **Frissítés 2 (2026-11-28):** az alábbiak is elkészültek:
> - **6/2. Debug:** külön `hitboxes` és `godMode` flag; fejlesztői szerveren alapból be, a Pages buildben ki. A spec ellentmondása feloldva.
> - **6/3. Hangolás:** a beégetett értékek a `tuning.js`-be kerültek, a UI-szövegek onnan olvasnak.
> - **6/4. Globális app:** megszűnt a `window.oceanCatApp`, az app a `game.registry`-n át érhető el. A scene-ek akciói `ui.setActions/clearActions` hívással kötődnek, és leállításkor törlődnek. A fenyegetésjelzés a `RunState`-ben van.
> - **6/5. Rendszerbontás:** új `InputController` és `OxygenSystem`, explicit frissítési sorrend a `PlayScene`-ben. A dokkolás forrása a hajó hitboxa.
> - **6/7. Assetek:** a macska modellje az `assets/` alá került, a zacskó és a telefon GLB-je be van kötve, a betöltési hibák konzolon és a menüben is látszanak.
> - **Döntés:** elfogyó életek esetén game over-képernyő jön, a futam véget ér (spec frissítve).
> - **További javítások:**
>   - A debug-körvonalak eltűnése: az elavult befoglaló gömb miatt a renderer kivágta őket.
>   - Kivétel, amikor a lövedék eléri a maximális hatótávot.
>   - Az environment entitás eltolta a teljes környezetet: ez volt a vízen látszó „doboz”.
>   - Statikus modellek összevonása: kb. 1 400 helyett kb. 340 rajzolási hívás képkockánként.
>
> **Frissítés 3 (2026-11-28):** elkészült a szünetmenü (beállítások, terület újraindítása, kilépés-megerősítés), a kisebb spec-eltérések javítása (hajó középen, folyamatos célzás, nehézségváltás, harapás- és sérülésanimáció, háló tartalma), az i18n-szótár ékezetekkel, a hozzáférhetőség (dialógusok, fókusz, Tab-csapda, Escape) és az ESLint/Prettier/Vitest. Minden változtatás témánként dokumentálva van a `docs/changes/` mappában; a hátralévő munka tervvel és kódmintákkal: `docs/changes/15-remaining-work.md`.
>
> **Korábbi hátralék (frissítés 2 szerint):** 6/6 (több terület), 6/8 (SettingsStore, SFX, némítás), tutorial, a szünetmenüben beállítások és kilépés-megerősítés, cápa-irányjelző és minimap, ékezetes szövegek és i18n, fókuszkezelés, Prettier/ESLint/Vitest. Ezenkívül a hajó a spec szerint a középső képernyőn lenne, a hitboxok nem forognak a macskával, és a JS csomag kb. 2 MB.

---

## 1. Összefoglaló

A kód kicsi (kb. 1 300 sor, 13 JS modul), és a felosztása jó irányba mutat. Külön modulban van a konfiguráció (`config/tuning.js`), a futamállapot (`state/RunState.js`), a 3D-s megjelenítés (`world/ThreeWorld.js`), az ütközés (`systems/CollisionSystem.js`), a hang és a DOM-alapú UI. A Phaser és a Three.js szerepe egyértelmű: a Phaser `HEADLESS` módban csak scene-életciklust és game loopot ad, egyetlen renderelő a Three.js, és csak egy render loop fut. Ez megfelel az `AGENTS.md` „ne legyen versengő render loop” elvének.

A fő gondok:

1. **Scene-életciklus hiba:** a győzelem- vagy game over-képernyőről a főmenübe lépve a `Play` scene leállítás nélkül tovább fut (részletek: 3.1).
2. **Globális service locator és felülírt callbackek:** a `window.oceanCatApp.actions` objektumot több scene írja felül, a felülírások élettartama nincs meghatározva.
3. **Szétszórt felelősség:** a `PlayerEntity.update` vezérli a dokkolást, a globális időt és a fenyegetésjelzést. A `GameUi` a globális objektumon keresztül olvassa a scene állapotát.
4. **A hangolás egy része kikerüli a `tuning.js`-t:** több helyen beégetett szám szerepel, és néhány tuning-érték sehol nincs felhasználva.
5. **Spec-eltérések és ellentmondások:** a debug mód alapból be van kapcsolva, és közben halhatatlanságot ad; egyetlen terület van; nincs oktatás, SFX és minimap; az életvesztés másképp működik, mint a specben.

Nagy újraírás nem kell. A javasolt lépések kicsik, és egyenként visszafordíthatók (lásd 6. fejezet).

---

## 2. Jelenlegi architektúra

```
index.html
 ├─ #world-canvas   ← Three.js WebGLRenderer (egyetlen vászon)
 ├─ #ui-root        ← GameUi (innerHTML template-ek)
 ├─ #toast-region
 └─ #phaser-runtime ← Phaser HEADLESS (1×1, nem rajzol)

main.js
 └─ window.oceanCatApp = { models, actions, audio, ui, game, loadAssets }
      ├─ AudioManager   (zene + MINDEN beállítás perzisztálása)
      ├─ GameUi         (DOM, eseménydelegálás → app.actions.*)
      └─ Phaser.Game    [Boot → Preload → Menu → Play]

PlayScene (játékmenet-vezérlő)
 ├─ RunState              (coin, élet, oxigén, rakomány, fejlesztések)
 ├─ ThreeWorld            (renderer, kamera, modellklónozás, mixerek)
 ├─ WorldObjectRegistry   (Set<WorldEntity>, update + syncVisual)
 ├─ CollisionSystem       (O(n²) kör/ellipszis, enter-only esemény)
 └─ Actors: Player, Shark, Urchin, Spear, Harpoon, Pickup, Boat, Bubble, Decoration, Environment
```

**Egy képkocka (`PlayScene.update`):**
`worldObjects.update` (minden entitás: `update`, majd `syncVisual` a Three.js objektumra) → `collisionSystem.update` → `updateHud` → kamera clamp → `worldView.update` (mixerek + render).

**Jó döntések, amelyeket érdemes megtartani:**

- A szimuláció 2D-s, a Three.js csak megjelenít. Egy irányú a szinkron (`WorldEntity.syncVisual`), és egy helyen van a koordináta-transzformáció (`ThreeWorld.toWorld`). Ez pontosan a spec „Phaser-objektum + Three.js modell” elve.
- A hitbox az entitáshoz tartozik, nem a modellhez. A debug-körvonal ugyanabból az adatból készül.
- Ha egy modell nem töltődik be, minden entitás dobozzal pótolja, így a játék hiányzó asset mellett is fut.
- A `tuning.js` `Object.freeze`-elt konfigurációja jó alap az adatvezérelt hangoláshoz.
- `dt` clamp (`Math.min(deltaMs / 1000, 0.05)`): egy lassú képkocka után nem ugrik át semmi.
- A Vite `base: "./"` és a workflow `--base` paramétere együtt helyes a GitHub Pages alútvonalán. A `assetsInlineLimit: 0` miatt a GLB-k külön fájlok maradnak.

---

## 3. Megállapítások

Súlyosság: **Magas**: hibás működés vagy erőforrás-szivárgás. **Közepes**: karbantarthatóság vagy spec-eltérés, ami hamarosan gondot okoz. **Alacsony**: stílus, apró kockázat.

### 3.1 [Magas] A „Főmenü” gomb nem állítja le a `Play` scene-t

- `game/src/scenes/GameScenes.js:34`: `app.actions.returnMenu = () => this.scene.start("Menu");`. Itt a `this` a **MenuScene**.
- A `returnMenu` gomb a game over- és a győzelem-képernyőn látható (`game/src/ui/GameUi.js:89-90`), amikor a `Play` fut.
- A Phaser `ScenePlugin.start(key)` a *saját* scene-t állítja le (`queueOp('stop', this.key)`), ami itt a már leállított `Menu`. Ezután a `Menu`-t indítja el. A `Play` futva marad.

**Következmények:**

- A `Play.cleanup()` nem fut le, ezért a `window`-ra tett `keydown`/`keyup` listener aktív marad, és a `ThreeWorld` (WebGL renderer, ResizeObserver) nem szabadul fel.
- A főmenüben az `F2` lenyomása a halott futam állapotát módosítja, és toastot dob („Debug mod: …”).
- A takarítás csak a következő `start("Play")`-nél történik meg, mert akkor a SceneManager leállítja a még futó példányt.

**Javítás:** a `returnMenu` callbacket mindig az aktív scene adja meg (a `Play` saját `this.scene.start("Menu")` hívással), vagy általános megoldásként `this.game.scene.stop("Play"); this.game.scene.start("Menu")`. Ez a 3.2 pontban leírt rendezéssel együtt szűnik meg tartósan.

### 3.2 [Magas] Globális `window.oceanCatApp` és felülírt `actions` callbackek

- `main.js:17` globálisan publikálja az appot. A scene-ek `window.oceanCatApp`-ból olvasnak (`GameScenes.js:17, 30, 43`), a `GameUi` pedig a Phaser scene-managerén keresztül nyúl a `Play` állapotába (`GameUi.js:69`).
- Az `actions` objektumba a `Menu` és a `Play` is ír, és senki nem törli. A `Play` után a `pause`/`buy`/`sell` egy leállított scene-re mutat, a `Play`-ből hívott `returnMenu` pedig a `Menu` closure-je (3.1).
- A UI-gombok és a scene-metódusok közti szerződés implicit: a `handleClick` egy hosszú `if/else` lánc, a hiányzó callbacket a `?.` csendben elnyeli.

**Javaslat:**

- Az `app` kontextust a Phaser `game.registry`-n vagy a scene-indítás `data` paraméterén keresztül add tovább, ne a `window`-on.
- Minden scene a `create`-ben regisztrálja a saját akcióit, és a `shutdown` eseménynél törölje őket. Egyszerűbb változat: `ui.setActions(scene, {...})`, ami mindig a teljes készletet cseréli le.
- A `threatNearby` és hasonló értékek kerüljenek a `RunState`-be (vagy egy HUD view-modelbe), és a scene adja át a UI-nak, ne a UI kérdezze le.

### 3.3 [Közepes] A `PlayerEntity` scene-szintű logikát is vezérel

`game/src/entities/Actors.js:69-124`, a `PlayerEntity.update` a mozgáson túl ezeket is csinálja:

- az oxigén fogyasztása és az oxigénhiány miatti sebzés,
- a **globális játékidő** léptetése (`state.elapsedSeconds += dt`, 121. sor). Ettől függ a `BubbleEntity` és az `UrchinEntity` mozgása, vagyis a regisztrációs sorrendtől függ, ki melyik képkocka idejét látja,
- `scene.threatNearby` kiszámítása az összes cápából (122. sor),
- a dokkolás indítása (`scene.maybeDock()`, 123. sor),
- debug módban az oxigén és az élet felülírása (88-93. sor; ugyanez a scene-ben is megtörténik: `GameScenes.js:138-140`).

Emiatt az entitás erősen kötődik a scene belső mezőihez (`inputState`, `atDock`, `paused`, `sharks`, `pickups`, `ui`), és nehéz önállóan érteni vagy tesztelni.

**Javaslat:** legyen egy kis `OxygenSystem` (vagy egy `RunRules` modul), amely a scene-ben, explicit sorrendben fut: *idő → oxigén → entitások → ütközés → dokk/terület-ellenőrzés → HUD*. A `PlayerEntity` csak mozgást, célzást és felvételi szándékot kezeljen.

### 3.4 [Közepes] Hangolási értékek kerülik meg a `tuning.js`-t

| Hely | Beégetett érték | Meglévő konfig |
|---|---|---|
| `Actors.js:95` | `60` (oxigén másodperc) | `OXYGEN.baseSeconds` |
| `Actors.js:102` | `5000`, `0.5` | `OXYGEN.damageEveryMs`, `OXYGEN.damageLives` |
| `Actors.js:161` | `1`, `0.5` sebzés | `ENEMY.shark.damageLives`, `ENEMY.urchin.damageLives` |
| `GameScenes.js:186` | `invulnerableMs = 1000` | nincs |
| `GameScenes.js:176` | dokk sugár `190` | nincs (közben a hajónak van hitboxa) |
| `Actors.js:139` | felvételi sugár `85` | nincs |
| `Actors.js:100, 117-118` | felszíni ofszetek `-20`, `-35`, `60`, `15` | részben `WORLD` |
| `GameUi.js:60, 77` | „8 másodperc”, „3 tárgy”, „+25%”, „1.5x” | `OXYGEN.refillSeconds`, `PLAYER.baseCapacity`, ... |

Nincs felhasználva: `OXYGEN.warnings`, `PLAYER.maxPurchasedLives`, `DEBUG.hitboxesKey`, `RunState.areaIndex`, `CollisionSystem.dirty/invalidate`.

Ha a specben módosul egy szám (a spec ezeket kifejezetten „kiinduló értéknek” nevezi), most két-három helyen kell átírni, és a UI-szöveg könnyen elcsúszik a tényleges értéktől.

### 3.5 [Közepes] A debug mód két funkciót mos össze, és alapból be van kapcsolva

- `tuning.js:56`: `enabledByDefault: true`. A `CollisionSystem.debugEnabled` egyszerre jelenti a hitbox-megjelenítést és a halhatatlanságot (`GameScenes.js:185`, `Actors.js:88`). Alapbeállítással **a játék nem veszíthető el**, a production build is így megy ki a Pages-re.
- A spec ellentmondásos: a `controls.md` szerint „Jelenleg a mód új játék indításakor alapértelmezés szerint aktív”, az `environment.md` szerint „Alapállapotban a hitboxok rejtve vannak”.
- Az állapot rossz helyen van: a „cheat” játékszabály, nem az ütközésrendszer tulajdonsága.

**Javaslat:** külön `debug.showHitboxes` és `debug.godMode` flag a `RunState`-ben vagy egy `DebugState`-ben, a Vite-tal szabályozott alapértékkel (`import.meta.env.DEV`). A spec-ellentmondást a `spec/`-ben kell feloldani.

### 3.6 [Közepes] A specben előírt, de hiányzó vagy eltérő funkciók

| Spec | Állapot a kódban |
|---|---|
| Több terület, „a megtisztítás megnyitja a következőt” (`game.md`) | Egyetlen `INITIAL_AREA`, a győzelem lezárja a futamot. Az `areaIndex` nincs használva. |
| Életvesztés után „megjelenik a hajó adásvételi menüje… a futam lezárul” (`game.md`, `menu.md`) | Game over-képernyő jelenik meg, a dokk-menü nem. Maga a spec is kétértelmű. |
| Életvesztéskor a merülés tárgyai visszakerülnek a területre (`environment.md`) | A felvett `PickupEntity` véglegesen törlődik (`Actors.js:151`). Visszaállításra nincs lehetőség. |
| Oktatás (`tutorial.md`) | Csak üres `tutorialStart`/`skipTutorial` akciók vannak, képernyő nincs. |
| SFX, külön némítás, zene alapértéke 50% (`menu.md`) | Nincs SFX, nincs némítás, a zene alapértéke 0.45. |
| Beállítások a szünetmenüből; kilépés megerősítéssel (`menu.md`) | A szünetmenüben nincs beállítás. A „Kilépés” azonnal kilép, nem kér megerősítést. |
| Cápa irányjelzése a HUD-on, minimap, mélységjelző (`enemy.md`, `environment.md`) | Csak „CAPA A KOZELBEN” szöveg látszik. |
| Villogás sérthetetlenség alatt, harapás animáció (`cat.md`) | Nincs. |
| A szigony célzása ±90° a fej irányában | Csak 3 diszkrét irány van (0°, ±90°). |
| A nehézség a futam közben módosítható (`game.md`) | Csak indításkor választható. |
| Szemét-darabszám a `szemet.md` szerint | A `szemet.md` nem ad darabszámot. A kódban 6 fix pozíció van. Ez spec-hiány. |

Ezek többsége a `README.md` szerint tudatosan későbbre hagyott „első szelet”. Architekturálisan az számít, hogy a **több terület** és az **életvesztés utáni visszaállítás** hiányzik a jelenlegi modellből. Erről a 4. fejezet szól.

### 3.7 [Közepes] Asset-kezelés

- `assets.js:2`: a játékos modellje a `study/cat-anim/cat-swim-rigged.glb`. A production így a `study/` mappától függ, pedig az `AGENTS.md` szerint a study nem production, és emiatt kell a `vite.config.js`-ben a `fs.allow: ".."` is. A modellt érdemes az `assets/` alá tenni.
- Az `assets/trash-bag.glb` és az `assets/trash-phone.glb` létezik, a kód mégis dobozt rajzol helyettük (`tuning.js:38, 42`, `visual: "box"`).
- A `PreloadScene` a `failures` listát elveti. Egy hibás modell egy pillanatra megjelenik a betöltési üzenetben, utána a játék csendben dobozzal megy tovább. Érdemes a konzolra és/vagy a menübe is jelezni.
- Minden `makeModel` hívás klónozza a materialokat (`ThreeWorld.js:82`). Most ez szükséges, mert a `detachEntity` felszabadítja őket. Sok entitásnál viszont a megosztott material és a referenciaszámlálás olcsóbb.
- Az AnimationMixer mindig az `animations[0]` klipet játssza (`ThreeWorld.js:92`). A spec harapás- és sérülésanimációt is kér, ehhez klipnév szerinti vezérlés kell.

### 3.8 [Alacsony] UI-réteg

- A `showHud` minden képkockán lefut. A szöveg- és szélesség-frissítés olcsó, de a `#hud-items` `innerHTML` 60 FPS-sel épül újra (`GameUi.js:72`). Elég akkor frissíteni, ha a rakomány változik.
- A képernyők nagy, egysoros template stringek. A szövegek ékezet nélküliek, a tárgyneveké (pl. „Muanyag zacskó”) vegyes. Az `AGENTS.md` kéri, hogy a felhasználói szövegek könnyen módosíthatók legyenek: érdemes egy `i18n/hu.js` szótár, és visszatenni az ékezeteket.
- A hozzáférhetőség hiányos: a képernyőváltásnál nem kerül a fókusz a panel első gombjára, a menük billentyűzettel csak Tab-bal járhatók, és a `Space` egy fókuszban maradt gombot is aktiválhat.
- A CSS a Google Fontsból importál (`game.css:1`). Offline vagy blokkolt hálózaton ez lassú vagy hiányzó betűt jelent. Opcionálisan a fontot self-hostolni lehet.

### 3.9 [Alacsony] Bemenet

- Saját `window` keydown/keyup kezelés fut a Phaser Input helyett. Ez HEADLESS módban érthető, de nincs `blur`/`visibilitychange` kezelés, ezért ablakváltás után „beragad” a lenyomott irány.
- A billentyűkiosztás objektum minden eseménynél újra létrejön (`GameScenes.js:125, 151`). Elég egyszer felépíteni a `create`-ben.
- Az input-leképezést (kiosztás → szándék) érdemes egy `InputController` osztályba tenni. Ez a tutorialnál és egy későbbi gamepad/touch támogatásnál is kelleni fog.

### 3.10 [Alacsony] Ütközés és mozgás

- Az ütközés csak belépéskor vált ki eseményt (`CollisionSystem.js:121`). Ha a macska a sérthetetlenség lejárta után is a sünön marad, nem sérül újra. A spec ezt nem rögzíti, de szándékos döntésként érdemes dokumentálni.
- Az ellipszis-ellipszis teszt az összeadott sugarakkal közelít (`CollisionSystem.js:26`). Átlós helyzetben pontatlan, de stabil, és kommentben jelölve van. Ez így rendben van.
- A `getActive()` minden képkockán két új tömböt hoz létre, és az ütközés O(n²). A jelenlegi kb. 50 entitásnál ez elhanyagolható. Ha több terület vagy több entitás jön, a csoportonkénti listák (player kontra enemy, spear kontra shark) egyszerűbbek és gyorsabbak.
- A cápa üldözés közben nincs függőlegesen korlátozva, így a felszínig, a hajóig követheti a macskát.
- A dokkolás távolságméréssel működik (`maybeDock`), miközben a hajónak van hitboxa és `collisionMask`-ja a player felé. Ez kétféle igazságforrás ugyanarra; elég az egyik.

### 3.11 [Alacsony] Kódstílus és minőségbiztosítás

- Sok sorban több utasítás áll (`GameScenes.js:175-208`, `ThreeWorld.js:53-61`, `GameUi.js:76-90`). Ez rontja az olvashatóságot és a diffek áttekinthetőségét. Prettier/ESLint hiányzik.
- A `WorldObjectRegistry` konstruktora `scene` paramétert vár, de a hívás paraméter nélküli (`GameScenes.js:46`).
- Nincs automatikus teszt. A `RunState`, a `hitboxesOverlap` és a bolt/eladás szabályai tiszta függvényként tesztelhetők lennének (Vitest, a Vite mellé minimális többletet jelent). Az `AGENTS.md` szerint teszt csak kérésre kerül be, ezért ez csak javaslat.

---

## 4. Felkészültség a következő lépésekre

**Több terület.** A pályaadat jelenleg egy konstans (`INITIAL_AREA`), és a `PlayScene.create` közvetlenül ebből spawnol. Javaslat:

- `config/areas.js` egy `AREAS` tömbbel; egy elem: szemét-elhelyezés, opcionálisan zóna és seed.
- `RunState.areaIndex` és `RunState.areaProgress[areaId]` (delivered halmaz).
- A `completeArea` ne terminál állapotot állítson be, hanem lépjen a `areaIndex + 1` területre: `scene.restart({ ...settings, carry: runState })` a megtartott `RunState`-tel. Az utolsó terület után jöhet a győzelem.

**Életvesztés utáni visszaállítás.** A rakományban már szerepel a `pickupId`. Ha a felvételkor a pickup csak *deaktiválódna* (`active = false`, a visual elrejtve), és nem törlődne, akkor halálkor a `cargo` tételei visszaaktiválhatók. Eladáskor véglegesen törölhetők. Ezt most érdemes megcsinálni, mert a több terület és a mentés is ugyanerre az „azonosítható szemétpéldány” modellre épül.

**Tutorial.** Külön `TutorialScene`, vagy a `PlayScene` egy `mode: "tutorial"` paraméterrel (ellenség nélküli terület az `AREAS`-ból). A 3.3 szerinti rendszerbontás (oxigén, input) után egyszerűen paraméterezhető.

**SFX.** Az `AudioManager` jelenleg zenekezelő és beállítás-tároló egyben. Javaslat: a `SettingsStore` legyen külön (perzisztálás, alapértékek a specből), az `AudioManager` kapja meg a `music`/`sfx` csatornákat és a némítást. Az SFX-hez Web Audio vagy Phaser-független `AudioBuffer` cache ajánlott, mert HEADLESS módban a Phaser hangrendszerére nem érdemes építeni.

---

## 5. Erőforrás-életciklus ellenőrzés

| Erőforrás | Létrehozás | Felszabadítás | Állapot |
|---|---|---|---|
| WebGLRenderer | `PlayScene.create` → `new ThreeWorld` (futamonként új) | `cleanup` → `renderer.dispose()` | OK, kivéve a 3.1 esetet. Ugyanazon a canvason futamonként új renderer jön létre. Megfontolandó egy app-szintű, újrahasznált renderer, a scene-enként csak a `THREE.Scene` cserélődne. |
| ResizeObserver | `ThreeWorld` | `destroy` | OK |
| Window key listenerek | `PlayScene.create` | `shutdown`/`destroy` | 3.1 esetén szivárog. |
| Klónozott materialok | `makeModel` | `detachEntity` | OK. Az environment materialjai kétszer szabadulnak fel (`detachEntity` és `destroy`), ez ártalmatlan. |
| Generált geometriák | `attachBox`, Bubble, Environment | `userData.generatedGeometry` alapján | A `BubbleEntity` gömbjén **nincs** `generatedGeometry` jelölés (`Actors.js:33`), ezért a geometria nem szabadul fel. Kicsi, de futamonként 24 darabbal nő. |
| Debug LineLoop | `CollisionSystem` | `WorldEntity.destroy`, `setDebug(false)` | OK. A `syncDebug` viszont képkockánként 48 új `Vector3`-at foglal entitásonként; a pozíció-attribútum helyben is frissíthető. |
| Audio elemek | `AudioManager` (app-szintű) | `beforeunload` | OK |

---

## 6. Javasolt sorrend

Minden lépés külön PR-ban, kis kockázattal végezhető el.

1. **Hibajavítás:** `returnMenu` a 3.1 szerint; `generatedGeometry` jelölés a buborékokon; `blur` esetén az input nullázása.
2. **Debug szétválasztása:** külön `showHitboxes` és `godMode`; az alapérték `import.meta.env.DEV`; a `controls.md` és az `environment.md` ellentmondásának feloldása.
3. **Hangolás centralizálása:** a 3.4 táblázat értékei a `tuning.js`-be; a UI-szövegek a konfigból olvassanak.
4. **Akció-szerződés rendezése:** `app` a `game.registry`-n át; scene-enkénti akciókészlet a `shutdown`-kor törölve; a UI-ból eltűnik a `window.oceanCatApp` hivatkozás.
5. **Rendszerbontás:** `OxygenSystem`/`RunRules` és `InputController` a scene-ben, explicit sorrenddel; a `PlayerEntity` szűkítése.
6. **Pickup-deaktiválás és visszaállítás** életvesztéskor, majd `AREAS` és területváltás.
7. **Assetek:** a cat modell az `assets/` alá; a bag/phone GLB bekötése; betöltési hibák jelzése.
8. **SettingsStore és SFX csatorna**, a spec szerinti alapértékekkel és némítással.
9. **Opcionális:** Prettier/ESLint, Vitest a tiszta logikára (csak ha a csapat kéri).

---

## 7. Spec-teendők

Ezeket a `spec/`-ben kell eldönteni, mielőtt a kód követi őket:

- A debug mód alapállapota (`controls.md` és `environment.md` ellentmond egymásnak).
- Életvesztés: game over-képernyő vagy dokk-menü, és utána mi „zárja le a futamot” (`game.md`, `menu.md`).
- Területenkénti szemét-darabszám és -eloszlás (az `environment.md` a `szemet.md`-re hivatkozik, de ott nincs ilyen adat).
- Folyamatos érintkezésnél ismétlődő sebzés (süntüske) – igen vagy nem.
- A területek száma, és mi történik az utolsó után.
