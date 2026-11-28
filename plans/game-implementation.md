# Óceánmacska – részletes megvalósítási terv

**Állapot:** első játszható produkciós verzió elkészült; build és böngészős ellenőrzés a helyi Node.js hiánya miatt még nem történt  
**Dátum:** 2026-11-28  
**Forrás:** a `spec/` dokumentumai és a jelenlegi `assets/`, `music/`, `study/` tartalma

> Megvalósítási jegyzet (2026-11-28): az első játszható változat elkészült a `game/` alatt. A specifikáció jelenlegi hiánya miatt egyetlen, hat tárgyból álló, 3×2 képernyős kezdőterület készült; a további területek és tartalomszámok a konfigurációban bővíthetők. A helyi környezetben nincs Node.js/npm, ezért buildet és böngészős futtatást nem lehetett ellenőrizni.

> Dekorációs frissítés: az új futamok 8 szikla- és 6 korallzátony-példányt helyeznek el véletlenszerűen a teljes tengerfenéken. A dekorációk külön Phaser-objektumok, Z-síkbeli rétegzésük csak látvány, hitboxuk nincs.

> Felszerelés-frissítés: a `harpoon.glb` a megvásárolt, macskát követő felszerelés, a `harpoon-spear.glb` a kilőtt lövedék. A `harpoon-spear.glb` pozitív X irányba néz; a renderelt forgatás ezt a lövedék 2D sebességéhez igazítja.

## 1. Cél és hatókör

A terv célja egy GitHub Pagesre telepíthető, böngészőben játszható Phaser + Three.js játék elkészítése a `game/` könyvtárban. A játékos az úszó macskát irányítja. A játék egyetlen folyamatos futam: a macska a hajóról indul, óceáni szemetet gyűjt, visszatér a hajó adásvételi menüjéhez, majd ugyanott folytatja. A fő cél a teljes pálya megtisztítása.

A terv a meglévő modelleket és zenéket használja. Nem írja felül a Blender-forrásokat, nem gyárt új képi vagy hangassetet, és nem változtat a prototípus tanulmányokon. A játék implementálása előtt az alább jelzett tartalmi hiányokat és néhány még meg nem adott játékszabályt rendezni kell.

## 2. Jelenlegi állapot és assetleltár

### Kód és telepítés

- A `game/` könyvtárban jelenleg csak a README van; nincs `package.json`, Vite-konfiguráció, forráskód vagy produkciós jelenet.
- A GitHub Actions Pages workflow a `game/package.json` fájlt, egy `build` parancsot és a `game/dist/` kimenetet várja. A buildnek tiszteletben kell tartania a workflow által átadott alútvonalas Vite `base` értéket.
- A működő tanulmányok Phaser 3.90.0, Three.js 0.179.1 és Vite 6.4.1 verziókat használnak. Ezekből a verziókból induljon a produkciós projekt is.
- A tanulmányok a Phaser `HEADLESS` életciklusát és frissítési ciklusát használják, miközben egy Three.js-renderer rajzol a látható canvasra. Ez legyen a kiinduló integrációs minta: egy látható canvas és egyetlen aktív renderhurok.
- A Pages workflow Node.js 22-t használ. A jelenlegi munkakörnyezetben a `node` és `npm` parancs nem érhető el, ezért a későbbi buildhez telepített Node.js 22 szükséges.

### Meglévő 3D assetek

| Játékelem | Elérhető fájl | Megjegyzés |
|---|---|---|
| Irányítható játékoskarakter (úszó macska) | `assets/swimming-cat.glb` és `study/cat-anim/cat-swim-rigged.glb` | A játékos ezt a karaktert irányítja. A produkcióhoz a riggelt, `Swim Loop` animációt tartalmazó tanulmány-GLB használható. A végleges játékcsomagba kerüljön be megbízható Vite-importtal; hosszabb távon a runtime-modellt a Blender-forrás mellé, az `assets/` alá érdemes rendezni. |
| Óceánjáró | `assets/ocean-liner.glb` | A hajó tanulmányában szerepel; vízfelszíni lebegéshez alkalmas. |
| Cápa | `assets/reef-shark.glb` | Tartalmazza a `Shark Swim - jaw and tail` animációt. |
| Tengeri sün | `assets/sea-urchin.glb` | Tartalmazza az `Urchin Idle - spine wave` animációt. |
| Műanyag palack | `assets/trash-bottle.glb` | A tanulmány szerint 10 coin értékű, vízfelszínen lebegő tárgy. |
| Fém üdítős doboz | `assets/trash-can.glb` | A tanulmányban Meow Cola dobozként szerepel, 10 coin értékkel. |
| Laptop | `assets/trash-laptop.glb` | A specifikáció szerinti 35 coin értékű tárgy. |
| Halászháló | `assets/trash-net.glb` | A tanulmány szerint 15 coin + a tartalom értéke. |

Az `assets/diver-cat.glb` teszteszköz, nem produkciós játékasset; ne töltsük be és ne csomagoljuk be a játékba. A játékoskarakterhez a riggelt úszó macska modelljét használjuk.

### Zeneleltár és tervezett szerep

A Windows fájlmetaadatából ellenőrzött hosszok:

| Fájl | Hossz | Tervezett szerep |
|---|---:|---|
| `music/game-over.mp3` | 1:04 | Game Over zene; ez a három közül a legrövidebb. Egyszer, a futam lezárásakor induljon. |
| `music/gameplay.mp3` | 5:19 | Folyamatos játékzene. |
| `music/menu.mp3` | 5:19 | Menüzene. |

A két hosszabb szám hossza azonos; a szerepkiosztás a felhasználó által megadott sorrendet követi. A játékzene és menüzene ismétlődjön, a Game Over track ne induljon újra automatikusan. Zenerészek közötti váltásnál használjunk rövid fade-et, és tartsuk be a böngésző első felhasználói interakcióhoz kötött hangindítási szabályát.

## 3. Hiányzó vagy tisztázandó bemenetek

### Jóváhagyott egyszerű helyettesítő assetek

Az `assets/` leltárában a zacskóhoz és telefonhoz nincs játékban használt modell, ezek jóváhagyott téglatest-helyettesítést kapnak. A szigonyhoz és lövedékéhez időközben elkészült két modell, ezért ezeket a produkciós játék beolvassa:

- **Műanyag zacskó** – 5 coin; egyszerű téglatest-megjelenítés.
- **Mobiltelefon** – 30 coin; keskeny, lapos téglatest-megjelenítés.
- **Szigony** – `assets/harpoon.glb`, vásárlás után a macska mellett jelenik meg.
- **Szigony lövedéke** – `assets/harpoon-spear.glb`, ezt használja a kilőtt Phaser-lövedék.

Ezek a helyettesítők a játék futásakor konfigurált méretű, egyszínű Three.js `BoxGeometry` látvánnyal jelenjenek meg, a saját Phaser `GameObject` példányukhoz kapcsolva. Nem kell hozzájuk Blender-modell, textúra vagy új Phaser tanulmány; a 2D kör/ellipszis hitboxuk ettől függetlenül konfigurálható.

### Hiányzó hanghatások

A `music/` könyvtárban három zene van, az `assets/` alatt nem találtam külön SFX-fájlokat. A specifikáció hangjelzést ír elő legalább az alacsony oxigénhez és a cápa észleléséhez. Szükség lesz ezekre a hangokra, továbbá célszerű begyűjtéshez, sérüléshez, eladás/vásárlás visszajelzéséhez és game over állapothoz is SFX-et biztosítani. Ha ezek már elkészültek, szükségem lesz a fájlok helyére és neveire; egyébként vagy későbbre kell hagyni az SFX-et, vagy külön jóváhagyás kell helyettesítő hangokra.

### Játékegyensúlyozási/content döntések, amelyeket a spec még nem rögzít

1. **Területek száma és szemétmennyiség:** nincs megadva, hány területből áll a teljes játék, és területenként hány palack, doboz, zacskó, háló, telefon és laptop van. A teljes takarítási célhoz ez szükséges.
2. **Oxigén alapérték:** ismert a 8 másodperces 0–100% feltöltés, de az alap palack merülési ideje/fogyási rátája és az oxigénfejlesztés egyes szintjeinek pontos kapacitása nincs kalibrálva.
3. **Cápa Y-eloszlás:** rögzített, hogy a spawn esély mélységgel függ össze és a darabszám a teljes pályára vonatkozik, de a súlyozó függvény nincs megadva. A terv konfigurálható, mélyebb zónák felé növekvő súlyt használ, miközben a teljes darabszám fix marad.
4. **Ellenségek és szigony:** az észlelési távolság, üldözési sebesség, feladás távolsága, szigony hatótávja, újratöltési ideje és elkábítás időtartama hiányzik.
5. **Pálya és végállapot:** ismert az egy terület 3×2 képernyős mérete, de a következő területek tartalma, az utolsó terület utáni győzelmi képernyő és folytatás/új játék viselkedése nincs részletezve.
7. **Mobilvezérlés:** a specifikáció billentyűzetet ír le, de a reszponzív canvas mobilon is használható lenne. Érintéses mozgásvezérlésről nincs döntés; első körben a menük legyenek érintéssel kezelhetők, a játékmenet billentyűzetes maradjon, hacsak nem kértek virtuális joystickot.

## 4. Javasolt technikai felépítés

### Produkciós projekt

- Hozzunk létre önálló Vite projektet a `game/` alatt, JavaScript ES modulokkal, a tanulmányokhoz igazodó Phaser/Three/Vite verziókkal. Ne használja a repository gyökérben lévő üres `package-lock.json`-t.
- A `game/package.json` tartalmazzon legalább `dev`, `build` és `preview` parancsot. A Vite konfiguráció maradjon kompatibilis a Pages workflow `--base` argumentumával.
- A GLB-ket és MP3-akat fájlimporttal vagy egy ellenőrzött asset-regiszteren keresztül kell betölteni; ne legyen domain-rootra mutató abszolút assetútvonal.
- A Three.js renderer birtokolja az egyetlen látható WebGL canvást. A Phaser `HEADLESS` módban felel a Scene-életciklusért, időzítésért, bemenetért és játékrendszerekért. A Phaser és Three.js nem indíthat egymástól független renderhurkot. A GLTF animációkat Three.js `AnimationMixer` kezeli.
- **Minden világban lévő játékelemnek saját Phaser JavaScript objektuma legyen.** Minden látható vagy interaktív objektum egy külön `Phaser.GameObjects.GameObject`-ból származó példány, amely a hiteles pozíciót, állapotot, interakciót és életciklust tárolja. A hozzá tartozó Three.js `Object3D` kizárólag a 3D látványt és GLTF animációt kezeli. Egy explicit registry frissíti és semmisíti meg a Phaser-objektumokat, és a Three.js transzformációkat ezekből szinkronizálja; ne legyen önálló, csak Three.js-ben létező gameplay entitás.
- Ez a megfeleltetés vonatkozik a macskára, hajóra, minden cápára/sünre, minden szeméttárgyra, minden szigony-lövedékre és minden különálló buborékra/környezeti játékelemre is. Egy összefüggő háttér- vagy vízréteg lehet egy környezeti Phaser-objektum, saját Three.js látvánnyal. A DOM menü/HUD felületek nem világobjektumok.
- A játéklogika és ütközés 2D síkban működik: Phaser-objektum pozíciója X/Y, minden világobjektum gameplay szinten azonos síkban van. A Three.js mélység/Z kizárólag modellvastagságot és renderelési réteget ad, soha nem befolyásolja a mozgást vagy az ütközést.
- A `CollisionSystem` minden Phaser világobjektumhoz egyszerű, konfigurálható kört vagy ellipszist tartson nyilván (lokális középponttal és sugarakkal/féltengelyekkel). Ütközést kizárólag ezek 2D alakzatai között vizsgáljon; a GLB mesh geometriáját nem használjuk fizikai hitboxként. Az `F2` a debug overlayt kapcsolja, amely az aktív hitboxok kör- és ellipsziskontúrját ugyanabban a kamera-koordinátarendszerben rajzolja ki.
- A DOM overlayt használjuk a főmenü, beállítások, adásvétel, tutorial és nagyobb modal felületek szövegéhez/formjaihoz; a játék HUD-ja DOM-ban vagy stabil, egyetlen UI-rétegben legyen, és a Three-világ kameragörgetése ne mozgassa el.
- A resize-t, scene leállást és újraindítást explicit kezeljük: renderer méretezés, event listener eltávolítás, `AnimationMixer` leállítás, GPU geometria/material felszabadítás.

### Forrásstruktúra-javaslat

```text
game/
  index.html
  package.json
  vite.config.js
  src/
    main.js
    config/                 # Phaser, világ és egyensúlyozható számok
    scenes/                 # Boot, Preload, Menu, Play, GameOver
    world/                  # 3D jelenet, kamera, víz, talaj, buborékok, WorldObjectRegistry
    entities/               # Phaser GameObject alosztályok és Three látványkapcsolatok
    systems/                # input, 2D CollisionSystem, oxygen, inventory, economy, progression, audio
    ui/                     # HUD, hajó-adásvétel, settings, pause, tutorial
    state/                  # futam állapota, események, beállítások
    styles/
```

A struktúra célja a felelősségek szétválasztása; a játék mechanikája egyszerű maradjon, ne építsünk általános frameworköt.

### Skillhasználati terv a meglévő Phaser-skillekből

Az implementáció az alábbi skill-sorrendet kövesse. A megfelelő `SKILL.md` fájlt az adott fázis előtt kell elolvasni, és az ott kötelezőként jelzett referenciafájlokat is akkor kell betölteni. A skill-ek útmutatók; a projektben ténylegesen használt Phaser **3.90.0** API az irányadó.

| Mikor | Skill | Mire használjuk ebben a játékban |
|---|---|---|
| A teljes munkafolyamat elején, majd fázisváltáskor | `.github/skills/phaser-game-director/SKILL.md` | A teljes játék fázisainak koordinálása, függőségek és elfogadási pontok követése. Nem jelent automatikus „AAA/premium” scope-ot, és nem indít assetgenerálást. |
| 1. projektalap létrehozásakor | `.github/skills/game-setup-and-config/SKILL.md` | Phaser GameConfig, HEADLESS életciklus, canvas/DOM csatlakoztatás és frissítési ciklus. A skill Phaser 4 példáit nem szabad változtatás nélkül átvenni; a Phaser 3.90.0 konfigurációt és működést kell ellenőrizni. |
| 1–6. fázisban, az első játszható szelettől a játékrendszerekig | `.github/skills/phaser-gameplay-systems/SKILL.md` | Játékmenet architektúra, Phaser GameObject alosztályok, entitások, input, update-sorrend, kamera, oxigén, inventory, coin, fejlesztések és területtisztítás. Előtte kötelező elolvasni a `references/gameplay-workflows.md` fájlt. |
| 2–5. fázisban, a 2D ütközés megtervezésekor | `.github/skills/phaser-gameplay-systems/references/physics-engine-selection.md`, `.github/skills/geometry-and-math/SKILL.md`; csak Arcade vizsgálatakor `.github/skills/physics-arcade/SKILL.md` | Eldönteni, hogy a kör- és ellipszishitboxokhoz elég-e saját, síkbeli overlap-vizsgálat. A terv alapértelmezése saját `CollisionSystem`; ne vegyük át automatikusan az Arcade Physics téglalaptesteit, és ne használjunk GLB-mesh ütközést. |
| Phaser GameObject osztályok és objektuméletciklus kialakításakor | `.github/skills/game-object-components/SKILL.md`, szükség szerint `.github/skills/groups-and-containers/SKILL.md` | Saját GameObjectek közös transzform- és állapotkezelése; hasonló entitások registryje/csoportosítása és lövedékek vagy buborékok poolozása. A komponensmixin API-kat a 3.90.0 verzióhoz ellenőrizni kell. |
| 2. pálya és görgetés implementálásakor | `.github/skills/cameras/SKILL.md` | Kamera követése, scroll, 3×2 képernyőnyi világ és határok. A Three.js kamera ugyanazt a 2D síkbeli scrollpozíciót kövesse; a Phaser 2D GameObjectek maradjanak a hiteles koordinátaforrások. |
| 2. assetbetöltési, majd 7. audiofázisban | `.github/skills/loading-assets/SKILL.md` | Phaser preload és betöltési állapotok, különös tekintettel az MP3-akra. A GLB-t a Three.js `GLTFLoader` tölti, a glTF csontanimációt a Three.js `AnimationMixer`; erre nem a Phaser sprite-animációs rendszert használjuk. |
| 3. és 5. fázisban, billentyűk és időzítők implementálásakor | `.github/skills/input-keyboard-mouse-touch/SKILL.md`, `.github/skills/time-and-timers/SKILL.md` | Nyíl/WASD kiosztás, 2 másodperces `E` tartás és release-nullázás, `Space`, `Escape`, `F2`, valamint oxigénfogyás/feltöltés és sérülés ütemezése. |
| 7. HUD, főmenü, hajóbolt, pause, tutorial és Game Over készítésekor | `.github/skills/phaser-game-ui-designer/SKILL.md` | UI állapotok, olvashatóság, keyboard/focus kezelés, HUD és menüfelületek. Előtte be kell olvasni a `references/ui-patterns.md` fájlt; a terv a beállításokhoz és hosszabb szöveghez DOM overlayt, a HUD-hoz pedig a kiválasztott skálázási megoldást használja. |
| 1. és 7. fázisban, resize/reszponzív viselkedésnél | `.github/skills/scale-and-responsive/SKILL.md` | Canvas és DOM UI illesztése, ablakméret-változás, mobil szélesség és fullscreen lehetőség. A Phaser Scale Manager viselkedését a Three renderer méretezésével összehangolni. |
| 7. zenei/sound rendszer kialakításakor | `.github/skills/audio-and-sound/SKILL.md` | Három zene váltása, loop/fade, külön music/SFX hangerő, böngésző-audio unlock, pause/game over takarítás. A skill leírása Phaser 4-re utal, ezért a konkrét hívásokat Phaser 3.90.0-val ellenőrizni kell. Audio-generátor nem szükséges a meglévő zenék használatához. |
| F2 hitboxnézet és tényleges futás közbeni hibakeresés/profilozás közben | `.github/skills/phaser-debug-profiler/SKILL.md` | Betöltés, scene/renderer életciklus, keyboard, resize, hibák és teljesítmény vizsgálata. Debug hibakeresés előtt kötelező a `references/debug-profile-checklists.md`; célzott teljesítménymérésnél a `references/checklists/performance-profile.md` is. Az F2 hitbox megjelenítés specifikált játékfunkció marad, alapból kikapcsolva. |
| Végső build, böngészős ellenőrzés és Pages kiadás előtt | `.github/skills/phaser-qa-release/SKILL.md` | Vite production build, `game/dist`, GitHub Pages base path, asset URL-ek, hang unlock, canvas és interakciók ellenőrzése. QA előtt kötelező a `references/qa-release-checklists.md`, továbbá a vizuális ellenőrzéshez `references/checklists/visual-verification.md`, játékpróbához `references/checklists/playtest-qa.md`, kiadáshoz `references/checklists/release.md`. Az F2 feature maradjon elérhető, de alapból legyen rejtve. |
| Csak Blender-modell létrehozásakor, módosításakor vagy exportjakor | `.github/skills/model-phaser-study/SKILL.md` | A meglévő dekorációs, szigony- és lövedék-GLB-k puszta használatakor nem szükséges. Új vagy módosított modellnél a skill szerint a hozzá illő `study/<model-slug>/` interaktív Phaser tanulmányt is létre kell hozni/frissíteni. |

**API-kompatibilitási szabály:** több telepített Phaser-skill dokumentációja Phaser 4 példákat tartalmaz, miközben a tanulmányok és az itt rögzített projekt Phaser 3.90.0-t használ. Minden ilyen példa/API használat előtt ellenőrizendő a jelenlegi Phaser 3.90.0-val és a futó tanulmányokkal; skillből verzióváltást vagy új dependencyt nem szabad következtetni.

**Feltételesen használandó skillek:** a `phaser-aaa-graphics-builder` csak külön vizuális polish fázisban kerüljön elő; a `phaser-audio-generator` csak akkor, ha hiányzó SFX generálását kérik; a `phaser-image-generator`/`phaser-sprite-generator` csak jóváhagyott új 2D assetek készítésére használható. A `physics-matter` nem indokolt a kör/ellipszis overlap játékszabályhoz. A Phaser sprite `animations` skill nem kezeli a GLB csontanimációit; arra a Three.js `AnimationMixer` szolgál. A `v3-to-v4-migration` és a v4-only feature skillek nem alkalmazhatók, mert a projekt nem migrál Phaser 4-re.

## 5. Részletes megvalósítási fázisok

### 0. Spec- és assetzárás

- A műanyag zacskóhoz és mobiltelefonhoz jóváhagyott téglatest-helyettesítőt használni; a szigonyhoz és a lövedékéhez a meglévő GLB-ket betölteni.
- A menü és gameplay zene kiosztását véglegesíteni.
- Rögzíteni a területek számát, területenkénti szemétlistát, oxigén alapértéket/fogyást, cápa spawn-súlyozást és szigony időzítéseit.
- Az úszó macska a játékoskarakter; produkciós modellként a `study/cat-anim/cat-swim-rigged.glb`-t használjuk, mert ebben van a működő `Swim Loop` animáció. A forrásmodell `assets/swimming-cat.blend`; az asset csomagolását és importútvonalát kell rögzíteni, nem a karakterválasztást.

**Kimenet:** jóváhagyott assetlista és konfigurációs értékek; még nincs játékkód.

### 1. Vite + Phaser/Three futóváz

- `game/package.json`, lockfile, Vite config, HTML és teljes képernyős játékkeret létrehozása.
- Phaser 3.90.0 `HEADLESS` jelenetciklus és egy Three.js renderer létrehozása, a működő tanulmány mintájára.
- Első betöltési állapot: modellek és zenék betöltési hibái jelenjenek meg érthetően, a hiba ne hagyjon üres, működésképtelen képernyőt.
- Reszponzív méretezés, repo-alútvonalas asset loading és cleanup ellenőrzése.

**Elfogadás:** a Vite dev szerveren megjelenik az egy canvasos próbaóceán, resize után is rajzol, az eszközök és zenefájlok betöltődnek.

### 2. 2D játéktér, kamera és 3D assetbetöltés

- Side-view 2D játéksíkot definiálni: X bal/jobb, Y vízfelszín–mélység, minden entitás ugyanazon a síkon van. A Three.js modellek 3D térfogata és Z-sorrendje csak látvány, játékszabályt nem befolyásol.
- A 3×2 képernyőnyi területet adatként definiálni; a kamera a macskát követve egyenletesen scrollozzon, a külső pályahatároknál álljon meg.
- Betölteni a hajót, riggelt macskát, animált cápát és sünöket, a hulladékmodelleket, szikla- és korallzátony-dekorációt, szigonyt és szigony-lövedéket; csak a zacskó és telefon kapjon egyszerű téglatest-helyettesítést. A méretezést és forgatást a tanulmányban rögzített léptékből indulva kell beállítani.
- Vízfelszín: visszafogott hullámmozgás; fenék; több mélységi/parallax buborékréteg; a mozgás a `study/cat-anim` és `study/ocean-liner` mintáit követheti.
- Minden entitás saját Phaser GameObject legyen, saját Three.js látvánnyal; az interaktív entitások kör/ellipszis hitboxot kapnak, a dekoráció és a tartott szigony nem ütközik. A GLB mesh geometriája soha ne legyen a hitbox.
- A `CollisionSystem` a 2D síkban kezelje a kör/kör és ellipszis ütközéseket; legyen külön kalibrálható macska-, cápa-, sün-, szemét- és szigonyhitbox.
- Az `F2` debug overlay kapcsolja be/ki az aktív hitboxok kirajzolását, a kamera scrollját követve. Dekoráció ne fedje az interakciókat vagy HUD-ot.

**Elfogadás:** az összes elérhető GLB stabilan betöltődik, a macska és a cápák animációja fut, a kamera scrollozik mind a négy irányba, a pályahatárok zártak, és minden ütközés a 2D síkban történik.

**Objektumkapcsolat:** a próbavilág minden objektumához tartozzon egy-egy saját Phaser `GameObject`; a registry ellenőrizze, hogy nincs Three-vizuál Phaser-játékelem nélkül, és a scene leállításakor mindkét oldali objektum felszabaduljon.

**Ütközési debug:** `F2`-re jelenjen meg és tűnjön el minden aktív kör/ellipszis hitbox körvonala; a forma maradjon a Phaser GameObject pozíciójához kötve scroll és resize közben is.

### 3. Játékosmozgás, felvétel és teherbírás

- Nyilak/WASD váltás beállításból; egyszerre a kiválasztott kiosztás működjön.
- A macska, felvehető tárgyak és minden egyéb gameplay entitás saját Phaser `GameObject` példány legyen; a pozíció és játékszabályi állapot a Phaser objektumon legyen a hiteles adat.
- Négyirányú úszás és a fej nézési irányának tárolása akkor is, amikor a macska áll.
- Interakciós távolságon belül az `E` 2 másodperces nyomva tartása vegyen fel pontosan egy tárgyat. Amíg `E` aktív, a macska ne mozogjon; elengedés minden részleges töltést nullázzon. Következő tárgyhoz külön új lenyomás kell.
- HUD: inventory 0/3, becsült eladási érték és felvételi folyamatjelző. Kapacitásfejlesztés után a kapacitás 3→6→12 legyen; a fejlesztés legfeljebb kétszer vásárolható.
- A tárgyakat futamszintű területállapot tartsa nyilván: felvételkor ideiglenesen tűnjenek el, sikeres hazaszállítás után végleg legyenek eltávolítva, életvesztéses futamvégnél az aktuális zsákmány visszakerüljön.

**Elfogadás:** felvétel mozgás nélkül működik, `E` elengedése után azonnal megszakad, a kapacitáskorlátot nem lehet túllépni.

### 4. Oxigén, felszín és hajó adásvételi pont

- Merüléskor oxigén fogyjon folyamatosan; HUD mutassa a százalékot és a 25%/10% figyelmeztetéseket.
- Nulla oxigénnél automatikus függőleges emelkedés induljon. Oxigénhiányos sebzésórát ugyanabban a pillanatban kell elindítani; 5 másodpercen belül az első fél élet levonása következzen, azután 5 másodpercenként újabb fél, amíg a macska a vízfelszín fölé nem ér.
- Hajóhoz érve jelenjen meg a tranzakciós menü, álljon meg a világ és az oxigénfogyás; az oxigéntöltés 8 másodperc alatt 0-ról 100%-ra haladjon és a menü alatt folytatódjon.
- Eladás csak kifejezett játékosi művelettel történjen; coin az eladott tárgyakból kerüljön az egyenlegre. A háló értéke 15 coin + a tartalma, a tartalom külön kapacitáshelyet ne fogyasszon.
- A bolt ugyanitt legyen. Ár/hatás/készlet a `economy.md` táblázatából; ismételhető fejlesztések összeadódnak és a teljes futam alatt megmaradnak.
- Oxygen refill menü alatt játékvilág-pauza kivétel legyen explicit: csak a töltés időzítője és az UI halad.

**Elfogadás:** a játékos oxigénhiány esetén automatikusan felúszik, a sebzést a szabályos ütemben kapja; hajónál a menü valóban megállítja a veszélyt és a 8 másodperces töltés látszik.

### 5. Ellenségek, szigony, veszteség és nehézség

- Területenként a kiválasztott nehézség teljes ellenségdarabszámát hozzuk létre: Easy 2 cápa/5 sün, Medium 4/7, Hard 8/10.
- Minden cápa, sün és létrejövő szigony-lövedék külön Phaser `GameObject` példányt kapjon, saját Three.js látvánnyal.
- A cápa spawnhelyeit mélységgel növekvő, konfigurálható Y-súly alapján osszuk ki, de az összdarabszám maradjon pontos. A cápa járőrözzön, észleléskor üldözzön, távolodás után térjen vissza; a játékos kapjon vizuális irányjelzést.
- A sün az alsó zónában mozogjon, érintése 0,5 életet vonjon le; cápa harapása 1 életet.
- A macska fejének célzási szöge legfeljebb 90 fokkal térhet ki felfelé vagy lefelé az előreirányhoz képest. A játékos a fel/le vagy W/S bemenettel céloz, a `Space` elsüti a szigonyt a beállított irányban.
- Élet 0-nál az aktuális, még el nem adott zsákmány vesszen el, korábbi coin és fejlesztés maradjon; az összes élet elfogyásakor induljon Game Over állapot és a rövid zene.

**Elfogadás:** ellenségszámok nehézségenként pontosak, mélység hat a cápaeloszlásra, veszélyjelzés működik, életvesztés és futamvége nem keveredik össze.

### 6. Területtisztítás és előrehaladás

- Minden szemétpéldány kapjon egyedi ID-t és állapotot: pályán, játékosnál, leadva.
- A terület HUD mutassa az összes és leadott hulladékot külön az aktuális zsákmánytól.
- A sikeresen visszavitt tárgyak végleg növeljék a tisztasági százalékot; ha a terület minden tárgya leadva, nyíljon meg a következő terület.
- Ha az utolsó területre nincs tartalomlista, az implementáció csak az első területet készítse el adatvezérelten, és a további területek konfigurációját kérje be; ne generáljon új szerzői tartalmat önállóan.

**Elfogadás:** terület teljes szeméttartalma leadható, a HUD 100%-ot mutat, a következő terület vagy a végső győzelmi állapot egyértelmű.

### 7. Menü, HUD, tutorial és zene

- Főmenü: új futam, nehézség, billentyűzetkiosztás, beállítások.
- Hajó menü: eladás, bolt, coin/élet/fejlesztés, terület-tisztaság, oxigéntöltés.
- Szünet: `Escape`, folytatás, beállítások, kilépés-megerősítés.
- Game Over: rövid zene egyszeri indítása, elvesztett zsákmány és futameredmény, új futam/főmenü.
- Játék elején rövid, átugorható oktatás és a `spec/tutorial.md` játékosútmutatójának megjelenítése.
- Központi AudioManager legyen a zene- és SFX-hangerőhöz; a menü/játék zene fade-del váltson, Game Over zárja le az előző zenét.
- A UI legyen billentyűzettel és mutatóeszközzel használható, reszponzív, az oxigén és üldöző cápa jelzése hang nélkül is érthető.
- SFX csak akkor kerüljön be, ha a hiányzó fájlok megérkeztek vagy helyettesítő hangok használatát jóváhagyták.

### 8. Telepítés és kiadásra kész állapot

- Vite production build ellenőrzése repository-alútvonallal, `game/dist/` outputtal.
- Betöltési hibák, hiányzó asset és sikertelen WebGL indítás esetére érthető hibaállapot.
- A `study/` projektek maradjanak érintetlenek. A game bundle csak a ténylegesen használt GLB-ket és három zenét tartalmazza.
- Kézi böngészős végigjátszás: menü→merülés→E-felvétel→ellenség/oxigén→hajó→eladás/vásárlás→területkitakarítás→Game Over.
- Ellenőrizni desktop/reszponzív méretezést, canvas nem üres, browser console/network hibák, zenei váltás és autoplay-unlock.

## 6. Fontos elfogadási kritériumok

- Egyetlen látható canvas, egy renderhurok; Phaser kezeli a scene-életciklust, Three.js a 3D rajzolást és GLB-animációkat.
- Minden világobjektumhoz pontosan egy saját Phaser `GameObject` tartozik; a hozzákapcsolt Three.js objektum csak a megjelenítési réteg, és életciklusa együtt jár a Phaser objektuméval.
- A játéktér 2D sík: a mozgás és ütközés csak X/Y tengelyen történik, minden hitbox kör vagy ellipszis; Three.js mesh-alapú ütközés nincs.
- `F2`-re a debug hitboxnézet be/ki kapcsol, és minden aktív kör/ellipszis hitbox a kamera scrolljával együtt látható.
- 3×2 képernyőnyi folyamatosan scrollozható pálya, zárt külső határokkal.
- Minden tárgy külön 2 másodperces `E` akcióval vehető fel, mozgás nélkül; elengedés nullázza a töltést.
- Oxigén 8 másodperc alatt töltődik 0–100%-ra a hajó menüjénél; az oxigénhiányos sebzés fél élet 5 másodpercenként, első időzítés a nullázás pillanatában indul.
- A begyűjtött hulladék csak hajónál adható el; sikeres leadás tisztítja a pályát, életvesztéskor az aktuális zsákmány elvész.
- Teherbírás 3→6→12; legfeljebb két kapacitásvásárlás. Fejlesztések megmaradnak és ismételhető hatásuk összeadódik.
- Ellenségdarabszám a teljes pályán pontos, cápaeloszlás Y-koordinátával mélység felé súlyozott.
- Game Over zene a legrövidebb MP3; a másik kettő szerepe véglegesítve a menü/játék váltáshoz.
- A teljes pályatisztítási cél és győzelmi állapot működik.
- GitHub Pages build a repository alútvonalán is betölti a modelleket és zenéket.

## 7. Nyitott pontok, amelyeket az implementáció előtt vissza kell jelezni

1. Hol vannak az alacsony oxigén- és cápaészlelési SFX-ek? Jelenleg csak a három zenei MP3 található meg.
2. Hány területből áll a teljes játék, és melyik területen milyen típusú/összdarabszámú szemét található?
3. Milyen alap oxigénmerülési időt és cápaészlelési/üldözési/szigony cooldown értékeket használjunk? A terv adatvezérelt, állítható konfigurációt javasol, de játékegyensúlyhoz kezdőértékek szükségesek.
4. Mobilon elég a reszponzív megjelenés és érinthető menü, vagy készüljön érintéses mozgásvezérlés is?

## 8. Végrehajtási sorrend és függőségek

```text
Assetek/spec döntései
        ↓
Vite + Phaser/Three alap → világ/kamera → macska/input
                                      ↓
                      begyűjtés/inventory → oxigén/hajó/shop
                                                    ↓
                         ellenségek/szigony → tisztítás/progression
                                                    ↓
                              menü/HUD/tutorial/audio → QA/Pages build
```

A zacskó és telefon helyettesítő modelljei egyszerű téglatestek; a szigony és a lövedék meglévő GLB-ket használ. Az SFX-fájlok továbbra is hiányoznak; ezek nélkül a zenei rendszer elkészülhet, az SFX események pedig asset érkezéséig kikapcsolva maradnak. A tartalmi mennyiségek és az egyensúlyozási értékek a vonatkozó fázis előtt véglegesítendők.
