# 10 – Szünetmenü: beállítások, terület újraindítása, kilépés-megerősítés

## Követelmény (spec/menu.md)

Az `Escape` játék közben szünetel. A szünetmenüben elérhető a folytatás, a beállítások és a kilépés a főmenübe. A kilépés megerősítést kér, mert az el nem adott zsákmány elvész. A beállítások játék közben is módosíthatók, és azonnal érvényesek; a nehézség az aktuális terület újraindításakor lép életbe (spec/game.md).

> **Javítás:** a „Folytatás” és az Escape eredetileg nem vette le a szünetpanelt; a `showHud()` most a `hidePause()`-zal kezd. Részletek: [16](16-pause-resume-fix.md).

## Nézetek

A szünetmenünek három nézete van a HUD fölött: `"main"`, `"settings"` és `"confirm"`. A `GameUi.pauseView` tárolja, melyik látszik.

```js
// game/src/ui/GameUi.js
showPause(state, view = "main") {
  this.root.querySelector(".pause-scrim")?.remove();             // egyszerre csak egy szünetréteg
  const heading = view === "settings" ? "settings-heading" : "pause-heading";
  this.root.insertAdjacentHTML("beforeend",
    `<div class="pause-scrim">${this.dialog(heading, "menu-card pause-card", this.pauseBody(state, view))}</div>`);
  this.view = "pause";
  this.pauseView = view;
  this.focusDialog();
}

pauseBody(state, view) {
  const p = TEXT.pause;
  if (view === "settings") return this.settingsBody({ inGame: true });
  if (view === "confirm") {
    return `<span class="eyebrow">${p.confirmEyebrow}</span><h2 id="pause-heading">${p.confirmTitle}</h2>
      <p>${p.confirmText(state.cargo.length, state.pendingValue)}</p>
      <button class="primary-button danger-button" data-action="confirm-quit">${p.confirmQuit}</button>
      <button class="text-button" data-action="back" data-autofocus>${p.cancel}</button>`;
  }
  return `<span class="eyebrow">${p.eyebrow}</span><h2 id="pause-heading">${p.title}</h2>
    <p>${p.summary(state.cargo.length, state.pendingValue)}</p>
    <button class="primary-button" data-action="resume" data-autofocus>${p.resume}</button>
    <button class="text-button" data-action="open-settings">${p.settings}</button>
    <button class="text-button" data-action="restart-area">${p.restart}</button>
    <button class="text-button" data-action="open-quit">${p.quit}</button>`;
}
```

A megerősítésnél a **„Mégse”** kapja a fókuszt, hogy egy véletlen Enter ne léptessen ki.

## Scene-akciók

```js
// game/src/scenes/GameScenes.js – PlayScene.create()
bindUiActions(this, {
  pause: () => this.openPause(),
  resume: () => this.closePause(),
  openSettings: () => this.ui.showPause(this.state, "settings"),
  openQuit: () => this.ui.showPause(this.state, "confirm"),
  back: () => this.ui.showPause(this.state, "main"),
  restartArea: () => this.restartRun(this.audio.settings),     // az elmentett (új) nehézséggel
  controlsChanged: (layout) => this.changeControls(layout),
  confirmQuit: () => this.scene.start("Menu"),
  // ...
});

/** Escape: szünet megnyitása → alnézetből vissza a főnézetbe → folytatás. */
handleEscape() {
  if (this.atDock || this.terminal) return;
  if (!this.paused) this.openPause();
  else if (this.ui.pauseView && this.ui.pauseView !== "main") this.ui.showPause(this.state, "main");
  else this.closePause();
}

restartRun(nextSettings = { difficulty: this.state.difficulty, controls: this.state.controls }) {
  this.audio.stopAll();
  this.scene.restart({ difficulty: nextSettings.difficulty, controls: nextSettings.controls });
}

changeControls(layout) {
  this.state.controls = layout === "wasd" ? "wasd" : "arrows";
  this.controls.setLayout(this.state.controls);   // azonnal érvényes
  this.ui.toast(TEXT.toast.controlsChanged);
}
```

## Közös beállítás-panel

A főmenü és a szünetmenü ugyanazt a törzset használja; játék közben megjelenik a nehézségről szóló megjegyzés:

```js
settingsBody({ inGame = false } = {}) {
  const s = this.audio.settings;
  const difficultyNote = inGame ? `<div class="settings-note">${TEXT.settings.difficultyNote}</div>` : "";
  return `...zene csúszka (data-setting="musicVolume")...${this.controlsChoice(s)}${this.difficultySelect(s)}${difficultyNote}
    <button class="primary-button" data-action="back">${TEXT.settings.back}</button>`;
}

handleInput(event) {
  const target = event.target;
  if (target.matches("[name='controls']") && target.checked) {
    this.audio.updateSettings({ controls: target.value });   // localStorage-ba ment
    this.actions.controlsChanged?.(target.value);            // csak játék közben van ilyen akció
  }
  if (target.matches("[name='difficulty']")) this.audio.updateSettings({ difficulty: target.value });
  // zene csúszka: a felirat azonnal frissül
}
```

A HUD billentyűsúgója is frissül: a `.hud` elem `data-controls` attribútuma alapján a `showHud` újrarajzol, ha a kiosztás megváltozott.

## Ellenőrzés (dev konzol)

```js
const s = window.__oceanCatGame.scene.getScene("Play");
window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));   // szünet
document.querySelector("[data-action=open-settings]").click();
const radio = document.querySelector("input[name=controls][value=wasd]");
radio.checked = true; radio.dispatchEvent(new Event("change", { bubbles: true }));
console.log(s.controls.keys.up);                                         // "KeyW"
window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));   // vissza a szünet főnézetre
document.querySelector("[data-action=open-quit]").click();                // megerősítés
```

A teszt után állítsd vissza a `localStorage` `ocean-cat-settings-v1` kulcsában a `controls` értékét.
