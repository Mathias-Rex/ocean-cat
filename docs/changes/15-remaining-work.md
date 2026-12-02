# 15 – Ami még hátravan

Minden tételnél: **mit kér a spec**, **döntés kell-e** a felhasználótól, **lépések** és **kódminta**. A kódminták kiindulópontok: illeszd őket a meglévő kódhoz a [README](README.md) konvenciói szerint, és mindig futtasd az ellenőrző parancsokat.

Javasolt sorrend: R6 (CI) → R4 (veszélyjelzés) → R3 (hang) → R5 (teljesítmény) → R2 (tutorial) → R1 (több terület).

**Státusz (2026-11-29, spec-ellenőrzés alapján):** az R1 (több terület), R2 (tutorial), R3 (SFX, némítás) és R4 (irányjelző, minimap, mélységjelző, villogó riasztás) még nincs megvalósítva. Az R7 három újabb eltéréssel bővült.

---

## R1 – Több terület

**Spec (game.md):** „Ha a terület összes szemete a hajóra kerül, a terület megtisztult, és megnyílik a következő terület.”

**⚠ Döntés kell előbb, a `spec/`-ben:** hány terület legyen; területenként milyen és hány szemét (az `environment.md` a `szemet.md`-re hivatkozik, de ott nincs darabszám); mi történjen az utolsó terület után; megmaradnak-e a coinok és fejlesztések területváltáskor (a spec alapján igen).

**Lépések:**
1. `tuning.js`: `INITIAL_AREA` helyett `AREAS` tömb.
2. `RunState`: a területen átívelő adatok (coin, élet, fejlesztések) maradnak, a területi adatok (`area`, `delivered`, `cargo`) cserélődnek.
3. `PlayScene.completeArea()`: ha van következő terület, újraindítás a megtartott állapottal; különben győzelem.

```js
// tuning.js
export const AREAS = Object.freeze([
  { id: "reef-01", collectibles: [/* a mostani INITIAL_AREA tartalma */] },
  { id: "reef-02", collectibles: [/* a spec szerint */] },
]);

// hu.js
areas: { "reef-01": "Kék lagúna", "reef-02": "Korallkert" },
```

```js
// RunState
constructor({ difficulty = "easy", controls = "arrows", carry = null } = {}) {
  // ...
  this.areaIndex = carry?.areaIndex ?? 0;
  this.area = structuredClone(AREAS[this.areaIndex]);
  this.coins = carry?.coins ?? 0;
  this.lives = carry?.lives ?? PLAYER.startLives;
  this.upgrades = carry ? { ...carry.upgrades } : { extraLife: 0, fins: 0, harpoon: 0, capacity: 0, oxygen: 0 };
  this.cargo = [];
  this.delivered = new Set();
}

/** Ami a következő területre átvihető. */
carryOver() {
  return { areaIndex: this.areaIndex + 1, coins: this.coins, lives: this.lives, upgrades: { ...this.upgrades } };
}

get hasNextArea() { return this.areaIndex + 1 < AREAS.length; }
```

```js
// PlayScene
completeArea() {
  if (this.state.hasNextArea) {
    this.ui.toast(TEXT.toast.areaCleared(this.state.areaName));      // új szöveg a hu.js-be
    this.scene.restart({ difficulty: this.state.difficulty, controls: this.state.controls, carry: this.state.carryOver() });
    return;
  }
  this.terminal = true;
  this.state.isWon = true;
  this.ui.showWin(this.state);
}
// create(settings): this.state = new RunState(settings);  // a carry így eljut a RunState-ig
// Megvásárolt szigony: ha state.upgrades.harpoon > 0, a create() végén hozd létre a HarpoonEntity-t is.
```

**Teszt:** `RunState.carryOver()` → az új `RunState` megtartja a coint és a fejlesztéseket, a `delivered` üres.

---

## R2 – Tutorial

**Spec (tutorial.md):** az első játék rövid, átugorható oktatással indul, ellenség nélküli területen, 7 lépésben; a beállításokból újraindítható; nem vonhat el életet vagy pénzt.

**Döntés kell:** honnan tudjuk, hogy „első játék” (javaslat: `localStorage` jelző a beállítások mellett).

**Lépések:**
1. `PlayScene.create(settings)` kapjon egy `mode: "tutorial"` opciót: ilyenkor nincs cápa és sün (`spawnEnemies` kihagyva), a `debug.godMode` igaz, és egy `TutorialController` fut.
2. A `TutorialController` lépésenként feltételt figyel, és a HUD fölött dialógusban mutatja a szöveget.
3. A lépések szövege a `hu.js` `tutorial` csoportjába kerül.

```js
// game/src/systems/TutorialController.js
export const TUTORIAL_STEPS = [
  { id: "start", done: () => true },                                                   // Tovább gomb
  { id: "move", done: ({ player, start }) => Math.hypot(player.x - start.x, player.y - start.y) > 200 },
  { id: "oxygen", done: () => true },
  { id: "collect", done: ({ state }) => state.cargo.length > 0 },
  { id: "capacity", done: () => true },
  { id: "return", done: ({ scene }) => scene.atDock },
  { id: "goal", done: () => true },
];

export default class TutorialController {
  constructor(scene) {
    this.scene = scene;
    this.index = 0;
    this.start = { x: scene.player.x, y: scene.player.y };
    this.waitingForContinue = true;
    scene.ui.showTutorialStep(TUTORIAL_STEPS[0].id);
  }

  next() { // a „Tovább” gomb akciója
    this.waitingForContinue = false;
    this.scene.ui.hideTutorialStep();
  }

  update() {
    const step = TUTORIAL_STEPS[this.index];
    if (!step || this.waitingForContinue) return;
    if (step.done({ scene: this.scene, player: this.scene.player, state: this.scene.state, start: this.start })) {
      this.index += 1;
      if (this.index >= TUTORIAL_STEPS.length) { this.scene.finishTutorial(); return; }
      this.waitingForContinue = true;
      this.scene.ui.showTutorialStep(TUTORIAL_STEPS[this.index].id);
    }
  }
}
```

```js
// GameUi – a HUD fölötti, nem blokkoló panel
showTutorialStep(id) {
  this.root.querySelector(".tutorial-card")?.remove();
  const t = TEXT.tutorial[id];
  this.root.insertAdjacentHTML("beforeend",
    `<section class="tutorial-card" role="dialog" aria-labelledby="tutorial-heading"><h2 id="tutorial-heading">${t.title}</h2><p>${t.text}</p>
     <button class="primary-button" data-action="tutorial-next" data-autofocus>${TEXT.tutorialNext}</button>
     <button class="text-button" data-action="skip-tutorial">${TEXT.tutorialSkip}</button></section>`);
  this.focusDialog();
}
```

A `SCENE_ACTIONS` táblázatba: `"tutorial-next": "tutorialNext"`. A `tutorial-start` és a `skip-tutorial` már szerepel benne.

---

## R3 – Hang: SFX, külön némítás, SettingsStore

**Spec (menu.md, cat.md, enemy.md):** külön zene- és SFX-hangerő (alapértelmezés: zene **50%**, SFX 70%), külön némítás; rövid hangjelzés a cápa észlelésekor és 10%-os oxigénnél; a hang az első interakció után indulhat.

**Döntés/asset kell:** hangeffekt-fájlok (a repo `music/` mappájában most csak zene van). Az `AGENTS.md` szerint authored hangot nem találunk ki; helyettesítő hang csak jelölve használható.

**Lépések:**
1. A beállítás-perzisztálás kerüljön ki az `AudioManager`-ből egy `SettingsStore`-ba.
2. SFX Web Audio API-val (`AudioContext` + `AudioBuffer` cache), mert a Phaser HEADLESS módban nem ad hangrendszert.
3. Események: `sharkDetected` (egy cápa `isChasing` hamisról igazra vált), `oxygenCritical` (10% alatt egyszer), `pickup`, `hurt`.

```js
// game/src/systems/SettingsStore.js
const KEY = "ocean-cat-settings-v1";
export const DEFAULT_SETTINGS = Object.freeze({
  controls: "arrows", difficulty: "easy", musicVolume: 0.5, sfxVolume: 0.7, musicMuted: false, sfxMuted: false,
});

export default class SettingsStore {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.settings = { ...DEFAULT_SETTINGS, ...this.read() };
    this.listeners = new Set();
  }
  read() { try { return JSON.parse(this.storage?.getItem(KEY) ?? "{}"); } catch { return {}; } }
  update(changes) {
    this.settings = { ...this.settings, ...changes };
    try { this.storage?.setItem(KEY, JSON.stringify(this.settings)); } catch { /* csak a munkamenetre */ }
    for (const listener of this.listeners) listener(this.settings);
  }
  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
}
```

```js
// game/src/systems/SfxPlayer.js
export default class SfxPlayer {
  constructor(settingsStore, urls) {           // urls: { sharkAlert: "...", oxygenLow: "...", ... }
    this.settings = settingsStore;
    this.urls = urls;
    this.buffers = new Map();
    this.context = null;
  }
  async unlock() {                              // első pointerdown/keydown után hívd
    this.context ??= new AudioContext();
    await this.context.resume();
    await Promise.all(Object.entries(this.urls).map(async ([key, url]) => {
      const data = await (await fetch(url)).arrayBuffer();
      this.buffers.set(key, await this.context.decodeAudioData(data));
    }));
  }
  play(key) {
    const { sfxMuted, sfxVolume } = this.settings.settings;
    const buffer = this.buffers.get(key);
    if (!this.context || !buffer || sfxMuted || sfxVolume <= 0) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    gain.gain.value = sfxVolume;
    source.buffer = buffer;
    source.connect(gain).connect(this.context.destination);
    source.start();
  }
}
```

```js
// PlayScene.update() – egyszeri jelzések
const chasing = this.sharks.some((shark) => shark.isChasing);
if (chasing && !this.state.threatNearby) this.sfx.play("sharkAlert");
this.state.threatNearby = chasing;
const critical = this.state.oxygen * 100 <= OXYGEN.criticalPercent;
if (critical && !this.oxygenCriticalPlayed) this.sfx.play("oxygenLow");
this.oxygenCriticalPlayed = critical;
```

A beállítás-panelen az SFX-csúszkát engedélyezni kell, és két némítás-kapcsolót kell hozzáadni (`<input type="checkbox" data-setting="musicMuted">`).

---

## R4 – Veszélyjelzés: cápa-irány, minimap, mélységjelző, kritikus oxigén

**Spec:** a HUD jelzi az üldöző cápák irányát (enemy.md); minimap vagy irányjelző mutatja a hajót és a terület szélét, mélységjelző a zónát (environment.md); 10%-os oxigénnél villogó jelzés (cat.md).

**Lépések:**
1. Képernyőszéli nyilak az üldöző cápákhoz és a hajóhoz (DOM, `#ui-root`-ban, HUD-elemként).
2. Egyszerű minimap: egy 160×60-as doboz, a pálya méretéhez arányosan.
3. Mélységjelző: „Felső zóna / Alsó zóna” a `player.y`-ból (`WORLD.height / 2` a határ).
4. Kritikus oxigén: CSS-villogás.

```js
// Képernyőszéli irányjelző pozíciója (tiszta függvény → tesztelhető)
// game/src/ui/edgeIndicator.js
export function edgeIndicator(target, camera, view, margin = 28) {
  const dx = target.x - camera.x;
  const dy = target.y - camera.y;
  const halfW = view.width / 2 - margin;
  const halfH = view.height / 2 - margin;
  if (Math.abs(dx) <= halfW && Math.abs(dy) <= halfH) return null;   // a képernyőn van, nem kell nyíl
  const scale = Math.min(halfW / Math.abs(dx || 1e-6), halfH / Math.abs(dy || 1e-6));
  return {
    left: `${50 + ((dx * scale) / view.width) * 100}%`,
    top: `${50 + ((dy * scale) / view.height) * 100}%`,
    angle: Math.atan2(dy, dx),                                        // CSS: rotate(${angle}rad)
  };
}
```

```js
// GameUi.showHud(state, { indicators }) – indicators: [{ id: "shark-3", kind: "shark", left, top, angle }]
const layer = this.root.querySelector("#hud-indicators");
layer.innerHTML = indicators.map((i) =>
  `<span class="edge-arrow is-${i.kind}" style="left:${i.left};top:${i.top};transform:translate(-50%,-50%) rotate(${i.angle}rad)" aria-hidden="true">➤</span>`).join("");
```

```css
#hud-oxygen-alert.is-critical { animation: oxygen-blink 0.6s steps(2, start) infinite; }
@keyframes oxygen-blink { to { visibility: hidden; } }
@media (prefers-reduced-motion: reduce) { #hud-oxygen-alert.is-critical { animation: none; text-decoration: underline; } }
```

A villogást a `showHud` kapcsolja: `alert.classList.toggle("is-critical", oxygen <= OXYGEN.criticalPercent)`.

---

## R5 – Teljesítmény

### R5.1 Kódszétválasztás

A JS csomag kb. 2,1 MB (gzippelve kb. 500 kB), mert a Phaser és a Three.js egy fájlban van. A cache-elhetőség miatt érdemes külön chunkba tenni őket:

```js
// game/vite.config.js – build
build: {
  assetsInlineLimit: 0,
  rollupOptions: {
    output: {
      manualChunks: { phaser: ["phaser"], three: ["three"] },
    },
  },
},
```

### R5.2 A rigelt macska mesh-ei

A macska 106 mesh-ből áll, és mivel rigelt, az [05](05-model-scale-and-assets.md) összevonása nem vonatkozik rá. A legtisztább megoldás Blenderben: a `study/cat-anim/build_rig.py`-ban a közös anyagú részeket összevonni (`bpy.ops.object.join()`) a riggelés előtt, utána újraexportálni, és az `assets/`-be másolni. Futásidőben is összevonhatók az azonos anyagú és azonos csontvázú `SkinnedMesh`-ek a `mergeGeometries`-szel, ha a `skinIndex` és a `skinWeight` attribútumok megmaradnak.

### R5.3 Renderer újrahasznosítása

Minden futam új `WebGLRenderer`-t hoz létre ugyanarra a canvasra. Ezt egy app-szintű rendererrel lehet kiváltani:

```js
// main.js
app.renderer = new THREE.WebGLRenderer({ canvas: document.querySelector("#world-canvas"), antialias: true });

// ThreeWorld konstruktor: (canvas, models, shadeElement, renderer)
this.renderer = renderer;           // nem hozza létre
// destroy(): a renderer.dispose()-t NEM hívja, csak a saját jelenetét takarítja
```

---

## R6 – Lint és tesztek a CI-ban

A Pages workflow jelenleg csak buildel. A lint és a tesztek a build elé kerülhetnek; így egy hibás commit nem kerül ki:

```yaml
# .github/workflows/deploy-pages.yml – a "Install game dependencies" után
      - name: Lint and test game
        working-directory: game
        run: |
          npm run lint
          npm run format:check
          npm test
```

**Döntés kell:** szabad-e, hogy a lint vagy teszthiba blokkolja a deployt (javaslat: igen).

---

## R7 – Ismert korlátok (nem hiba, de tudni kell róluk)

- **Hitbox-mintavételezés:** a forgó ellipszisek ütközése 32 peremponttal közelít ([07](07-rotated-hitboxes-and-debug-outlines.md)); 1–2 px-es súrlódás kimaradhat.
- **A cápa hitboxa:** a befoglaló doboz közepére esik, a farokúszó miatt kissé hátrébb, mint a test. Javítás: `ENEMY.shark.collision.offsetX` pozitív értéke (pl. `25`); a forgatás és a tükrözés már kezeli az offsetet.
- **A takarás-vizsgálat** a dekoráció befoglaló dobozával számol ([09](09-seabed-decoration-layers.md)), ezért egy ritkás korall akkor is halványulhat, ha a mögötte lévő objektum a lyukban látszana.
- **Folyamatos érintkezés:** az ütközés csak belépéskor sebez (a spec ezt nem rögzíti). Ha folyamatos sebzés kell, a `CollisionSystem.update` mellé egy `stay` eseményt kell felvenni, és a sérthetetlenségi idő szabályozza a gyakoriságot.
- **A tesztböngésző fojtása:** automatizált böngészőben a háttérablak rAF-je kb. 2 FPS-re esik. Ilyenkor a dev konzolból kézzel léptess (`s.update(0, 16)`), és ne a valós sebességet mérd.
- **Kamera (spec-eltérés):** a kamera folyamatosan a macskát követi (`PlayScene.clampCameraX/Y`), a spec (`environment.md`) viszont azt írja, hogy a kamera akkor scrollozik a szomszédos területre, amikor a macska a látható képernyő széléhez közelít. Funkcionálisan hasonló, de nem a leírt viselkedés. Döntés kell: a spec igazítása a jelenlegi működéshez, vagy élvezérelt scrollozás.
- **Oxigéntöltés korai kilépésnél (spec nem rögzíti):** a hajó menüjének bezárásakor (`PlayScene.closeDock`) a töltés megáll az aktuális szinten, és a merülés a részlegesen feltöltött palackkal folytatódik. A spec (`cat.md`, `menu.md`) csak azt mondja, hogy a töltés a menü alatt is halad. Döntés kell: a bezárás csak teljes töltöttségnél legyen engedélyezett, vagy maradjon a részleges töltés.
- **Zene alapértelmezett hangereje:** javítva 0,45-ről 0,5-re (50%, `menu.md`) az `AudioManager.js`-ben. A már mentett beállítások nem változnak.
