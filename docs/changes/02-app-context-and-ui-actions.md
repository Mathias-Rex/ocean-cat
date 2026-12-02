# 02 – App-kontextus és scene-enkénti UI-akciók

## Probléma

- A `main.js` globálisan publikálta az appot (`window.oceanCatApp`), a scene-ek és a UI innen olvastak.
- Az `app.actions` objektumot több scene írta felül, és senki nem törölte. Egy leállított scene closure-jei élők maradtak (ebből lett az [01](01-scene-lifecycle-and-input-fixes.md) 1.1-es hibája).
- A `GameUi` a Phaser scene-managerén át olvasta a `Play` állapotát (`window.oceanCatApp.game.scene.getScene("Play").threatNearby`).

## Megoldás lépésről lépésre

### 1. Az app a Phaser registryn keresztül érhető el

```js
// game/src/main.js
const audio = new AudioManager();
const app = {
  models: {},
  loadFailures: [],
  audio,
  ui: new GameUi(
    document.querySelector("#ui-root"),
    document.querySelector("#toast-region"),
    audio,
    document.querySelector("#damage-flash"),
  ),
  loadAssets: (progress) => AssetLoader.loadAll(progress),
};

const game = new Phaser.Game({ /* ...HEADLESS konfiguráció... */ scene: [BootScene, PreloadScene, MenuScene, PlayScene] });
game.registry.set(APP_KEY, app); // APP_KEY = "app", a GameScenes.js exportálja

// Csak fejlesztéskor, konzolos vizsgálathoz:
if (import.meta.env.DEV) window.__oceanCatGame = game;
```

A `game.registry` a `new Phaser.Game()` után azonnal elérhető, a scene-ek `create()`-je pedig később fut le, ezért a sorrend biztonságos.

Scene-ben:

```js
const app = this.registry.get(APP_KEY);
app.ui.showMainMenu(app.audio.settings, app.loadFailures);
```

### 2. A UI-akciókat mindig az aktív scene adja, és leállításkor törlődnek

```js
// game/src/ui/GameUi.js
setActions(owner, actions) {
  this.actionsOwner = owner;
  this.actions = actions;
}

clearActions(owner) {
  if (this.actionsOwner !== owner) return; // csak a saját akcióit törölheti
  this.actionsOwner = null;
  this.actions = {};
}
```

```js
// game/src/scenes/GameScenes.js
function bindUiActions(scene, actions) {
  const ui = scene.registry.get(APP_KEY).ui;
  ui.setActions(scene, actions);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => ui.clearActions(scene));
}

// MenuScene.create()
bindUiActions(this, {
  startRun: (settings) => this.scene.start("Play", settings),
  openSettings: () => app.ui.showSettings(),
  back: showMenu,
});
```

Az `owner` ellenőrzés miatt nem baj, ha a `Menu` leállítása a `Play` indítása után futna le: a Menu nem törölheti a Play akcióit.

### 3. A gombok egy táblázaton át hívják az akciókat

```js
// game/src/ui/GameUi.js
const SCENE_ACTIONS = {
  "close-panel": "closePanel",
  resume: "resume",
  pause: "pause",
  sell: "sell",
  "return-menu": "returnMenu",
  back: "back",
  "open-settings": "openSettings",
  "open-quit": "openQuit",
  "confirm-quit": "confirmQuit",
  "restart-area": "restartArea",
};

handleClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  if (action === "open-guide") this.showGuide();
  else if (action === "start-run") this.actions.startRun?.(this.readMenuSettings());
  else if (action === "restart") this.actions.startRun?.(this.audio.settings);
  else if (action === "buy") this.actions.buy?.(button.dataset.item);
  else if (SCENE_ACTIONS[action]) this.actions[SCENE_ACTIONS[action]]?.();
}
```

**Új gomb hozzáadása:**
1. A HTML-ben: `<button data-action="valami">`.
2. A `SCENE_ACTIONS` táblázatban: `"valami": "valamiAction"`.
3. A scene `bindUiActions` objektumában: `valamiAction: () => ...`.

### 4. A UI nem kérdezi le a scene-t, a scene adja át az állapotot

```js
// game/src/state/RunState.js – konstruktor
this.threatNearby = false;

// PlayScene.update()
this.state.threatNearby = this.sharks.some((shark) => shark.isChasing);

// GameUi.showHud(state)
const text = oxygen <= OXYGEN.criticalPercent ? TEXT.hud.alertCritical
  : low ? TEXT.hud.alertLow
  : state.threatNearby ? TEXT.hud.alertShark
  : TEXT.hud.alertSafe;
```

## Ellenőrzés

```sh
grep -rn "oceanCatApp" game/src   # nem adhat találatot
```

## Buktatók

- Ne tedd vissza a `window`-ra az appot „csak gyorsan”. A `window.__oceanCatGame` kizárólag dev-only debugeszköz.
- Az `actions` objektumot mindig **egészben** cseréld (`setActions`), ne kulcsonként írd felül.
