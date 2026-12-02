import { DEBUG, DIFFICULTIES, OXYGEN, PLAYER, PLAYER_CHARACTERS, SHOP } from "../config/tuning.js";
import { TEXT, escapeHtml as esc } from "../i18n/index.js";
import { isMaxed, missingCoins } from "../systems/Shop.js";

const FOCUSABLE =
  "button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])";
const SHOP_ORDER = ["extraLife", "fins", "harpoon", "capacity", "oxygen"];

// data-action → method on the active scene's action set. UI-only actions are handled in handleClick.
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
  "tutorial-start": "tutorialStart",
  "skip-tutorial": "skipTutorial",
};

const percent = (value) => Math.round(value * 100);

/**
 * DOM user interface. Scenes hand over their actions with setActions; every screen is rendered from
 * TEXT (src/i18n). Dialog screens get role="dialog", initial focus and a Tab focus trap.
 */
export default class GameUi {
  constructor(root, toastRoot, audio, flashElement = null) {
    this.root = root;
    this.toastRoot = toastRoot;
    this.audio = audio;
    this.flashElement = flashElement;
    this.toastTimer = 0;
    this.actions = {};
    this.actionsOwner = null;
    this.view = "loading";
    this.pauseView = null;
    root.addEventListener("click", (event) => this.handleClick(event));
    root.addEventListener("input", (event) => this.handleInput(event));
    root.addEventListener("change", (event) => this.handleInput(event));
    root.addEventListener("keydown", (event) => this.trapFocus(event));
  }

  /** The active scene supplies the full action set; buttons without a handler do nothing. */
  setActions(owner, actions) {
    this.actionsOwner = owner;
    this.actions = actions;
  }

  clearActions(owner) {
    if (this.actionsOwner !== owner) return;
    this.actionsOwner = null;
    this.actions = {};
  }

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

  handleInput(event) {
    const target = event.target;
    if (target.matches("[name='controls']") && target.checked) {
      this.audio.updateSettings({ controls: target.value });
      this.actions.controlsChanged?.(target.value);
    }
    if (target.matches("[name='difficulty']")) this.audio.updateSettings({ difficulty: target.value });
    if (target.matches("[name='character']") && PLAYER_CHARACTERS[target.value])
      this.audio.updateSettings({ character: target.value });
    if (target.matches("[data-setting='musicVolume']")) {
      this.audio.setMusicVolume(Number(target.value) / 100);
      const label = target.closest("label")?.querySelector("span");
      if (label) label.textContent = TEXT.settings.music(Number(target.value));
    }
    if (target.matches("[data-setting='sfxVolume']")) this.audio.setSfxVolume(Number(target.value) / 100);
  }

  // ---- Rendering helpers -------------------------------------------------------------------------

  /** Replaces the whole UI. Dialog screens receive focus on their first control (or [data-autofocus]). */
  render(view, html) {
    this.view = view;
    this.pauseView = null;
    this.root.innerHTML = html;
    this.focusDialog();
  }

  focusDialog() {
    const dialogs = this.root.querySelectorAll("[role='dialog']");
    const dialog = dialogs[dialogs.length - 1];
    if (!dialog) {
      if (this.root.contains(document.activeElement)) document.activeElement.blur();
      return;
    }
    (dialog.querySelector("[data-autofocus]") ?? dialog.querySelector(FOCUSABLE))?.focus();
  }

  /** Keeps Tab / Shift+Tab inside the top-most dialog. */
  trapFocus(event) {
    if (event.key !== "Tab") return;
    const dialogs = this.root.querySelectorAll("[role='dialog']");
    const dialog = dialogs[dialogs.length - 1];
    if (!dialog) return;
    const items = [...dialog.querySelectorAll(FOCUSABLE)];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  dialog(id, className, body) {
    return `<section class="${className}" role="dialog" aria-modal="true" aria-labelledby="${id}">${body}</section>`;
  }

  // ---- Screens ---------------------------------------------------------------------------------

  showLoading(progress = 0, message = TEXT.loading.initial) {
    this.view = "loading";
    this.root.innerHTML = `<div class="screen"><section class="loading-card" role="status" aria-live="polite"><p class="eyebrow">${TEXT.brand.eyebrow}</p><h1>${esc(message)}</h1><div class="progress-track"><i style="width:${percent(progress)}%"></i></div><span>${percent(progress)}%</span></section></div>`;
  }

  difficultySelect(settings) {
    const options = Object.keys(DIFFICULTIES)
      .map(
        (key) =>
          `<option value="${key}" ${settings.difficulty === key ? "selected" : ""}>${TEXT.difficulty[key]}</option>`,
      )
      .join("");
    return `<label class="field"><span>${TEXT.menu.difficulty}</span><select name="difficulty">${options}</select></label>`;
  }

  characterSelect(settings) {
    const options = Object.keys(PLAYER_CHARACTERS)
      .map(
        (key) =>
          `<option value="${key}" ${settings.character === key ? "selected" : ""}>${TEXT.characters[key]}</option>`,
      )
      .join("");
    return `<label class="field"><span>${TEXT.menu.character}</span><select name="character">${options}</select></label>`;
  }

  controlsChoice(settings) {
    const radio = (value) =>
      `<label><input type="radio" name="controls" value="${value}" ${settings.controls === value ? "checked" : ""}> ${TEXT.controls[value]}</label>`;
    return `<fieldset class="field controls-choice"><legend>${TEXT.menu.controls}</legend>${radio("arrows")}${radio("wasd")}</fieldset>`;
  }

  showMainMenu(settings = this.audio.settings, missingModels = []) {
    this.clearToast();
    const missing = missingModels.length
      ? `<div class="settings-note" role="alert">${esc(TEXT.menu.missingModels(missingModels.join(", ")))}</div>`
      : "";
    const card = this.dialog(
      "menu-heading",
      "menu-card",
      `<h2 id="menu-heading" class="visually-hidden">${TEXT.brand.name}</h2>${this.characterSelect(settings)}${this.difficultySelect(settings)}${this.controlsChoice(settings)}${missing}<button class="primary-button" data-action="start-run" data-autofocus>${TEXT.menu.start}</button><div class="menu-actions"><button class="text-button" data-action="open-guide">${TEXT.menu.guide}</button><button class="text-button" data-action="open-settings">${TEXT.menu.settings}</button><a class="text-button" href="./wiki.html">${TEXT.menu.wiki}</a></div>`,
    );
    this.render(
      "menu",
      `<div class="screen menu-screen"><div class="menu-title"><span class="eyebrow">${TEXT.menu.eyebrow}</span><h1>${TEXT.brand.titleTop}<span>${TEXT.brand.titleBottom}</span></h1><p>${TEXT.menu.tagline}</p></div>${card}<div class="menu-hint">${TEXT.menu.hint(PLAYER.pickupHoldMs / 1000, DEBUG.toggleKey)}</div></div>`,
    );
  }

  readMenuSettings() {
    const difficulty = this.root.querySelector("[name='difficulty']")?.value ?? this.audio.settings.difficulty;
    const controls = this.root.querySelector("[name='controls']:checked")?.value ?? this.audio.settings.controls;
    const character = this.root.querySelector("[name='character']")?.value ?? this.audio.settings.character;
    this.audio.updateSettings({ difficulty, controls, character });
    return { difficulty, controls, character };
  }

  settingsBody({ inGame = false } = {}) {
    const s = this.audio.settings;
    const difficultyNote = inGame ? `<div class="settings-note">${TEXT.settings.difficultyNote}</div>` : "";
    return `<span class="eyebrow">${TEXT.settings.eyebrow}</span><h2 id="settings-heading">${TEXT.settings.title}</h2><label class="field"><span>${TEXT.settings.music(percent(s.musicVolume))}</span><input type="range" min="0" max="100" value="${percent(s.musicVolume)}" data-setting="musicVolume" data-autofocus></label><label class="field"><span>${TEXT.settings.sfxUnavailable}</span><input type="range" min="0" max="100" value="${percent(s.sfxVolume)}" data-setting="sfxVolume" disabled></label><div class="settings-note">${TEXT.settings.sfxNote}</div>${this.controlsChoice(s)}${this.difficultySelect(s)}${difficultyNote}<button class="primary-button" data-action="back">${TEXT.settings.back}</button>`;
  }

  showSettings() {
    this.render(
      "settings",
      `<div class="screen modal-screen">${this.dialog("settings-heading", "menu-card settings-card", this.settingsBody())}</div>`,
    );
  }

  showGuide() {
    const steps = TEXT.guide
      .steps({
        holdSeconds: PLAYER.pickupHoldMs / 1000,
        damageSeconds: OXYGEN.damageEveryMs / 1000,
        damageLives: OXYGEN.damageLives,
        debugKey: DEBUG.toggleKey,
      })
      .map((step) => `<li>${step}</li>`)
      .join("");
    const note = TEXT.guide.note({
      refillSeconds: OXYGEN.refillSeconds,
      capacity: PLAYER.baseCapacity,
      capacityUpgrades: SHOP.capacity.maxPurchases,
    });
    this.render(
      "guide",
      `<div class="screen modal-screen">${this.dialog("guide-heading", "menu-card guide-card", `<span class="eyebrow">${TEXT.guide.eyebrow}</span><h2 id="guide-heading">${TEXT.guide.title}</h2><ol>${steps}</ol><div class="settings-note">${note}</div><button class="primary-button" data-action="back" data-autofocus>${TEXT.guide.back}</button>`)}</div>`,
    );
  }

  hudHtml(state) {
    const keys = state.controls === "wasd" ? TEXT.controls.wasdKeys : TEXT.controls.arrowsKeys;
    return `<div class="hud" data-controls="${state.controls}"><div class="hud-top"><div class="hud-brand"><span class="brand-mark" aria-hidden="true">≈</span><span>${TEXT.brand.eyebrow}<small id="hud-area"></small></span></div><div class="hud-objective"><span class="eyebrow">${TEXT.hud.cleanliness}</span><strong id="hud-clean">0%</strong><div class="mini-progress"><i id="hud-clean-bar"></i></div></div><button class="hud-pause" data-action="pause" aria-label="${TEXT.hud.pause}">Ⅱ</button></div><div class="hud-bottom"><div class="status-card"><span class="eyebrow">${TEXT.hud.oxygen}</span><strong id="hud-oxygen-value">100%</strong><div class="meter oxygen-meter"><i id="hud-oxygen-bar"></i></div><small id="hud-oxygen-alert" role="status" aria-live="polite">${TEXT.hud.alertSafe}</small></div><div class="status-card cargo-card"><span class="eyebrow">${TEXT.hud.cargo}</span><strong id="hud-cargo">0 / 3</strong><small id="hud-value"></small><div id="hud-items" class="cargo-pills"></div></div><div class="status-card lives-card"><span class="eyebrow">${TEXT.hud.lives}</span><strong id="hud-lives">♥ ♥ ♥</strong><small id="hud-coins"></small></div></div><div class="controls-hint"><kbd>${keys}</kbd> ${TEXT.hud.move} <kbd>E</kbd> ${TEXT.hud.collect} <kbd>ESC</kbd> ${TEXT.hud.pauseKey}</div></div>`;
  }

  showHud(state) {
    // The pause layer sits on top of the HUD; returning to the HUD must remove it.
    this.hidePause();
    const hud = this.root.querySelector(".hud");
    if (!hud || hud.dataset.controls !== state.controls) this.render("hud", this.hudHtml(state));
    this.view = "hud";
    // During play keyboard focus must not stay on a HUD button, or Space would press it instead of firing.
    if (this.root.contains(document.activeElement)) document.activeElement.blur();
    const oxygen = Math.max(0, percent(state.oxygen));
    this.setText("hud-area", state.areaName.toUpperCase());
    this.setText("hud-clean", `${state.cleanPercent}%`);
    this.setWidth("hud-clean-bar", state.cleanPercent);
    this.setText("hud-oxygen-value", `${oxygen}%`);
    this.setWidth("hud-oxygen-bar", oxygen);
    const alert = this.root.querySelector("#hud-oxygen-alert");
    if (alert) {
      const low = oxygen <= OXYGEN.warningPercent;
      const text =
        oxygen <= OXYGEN.criticalPercent
          ? TEXT.hud.alertCritical
          : low
            ? TEXT.hud.alertLow
            : state.threatNearby
              ? TEXT.hud.alertShark
              : TEXT.hud.alertSafe;
      if (alert.textContent !== text) alert.textContent = text;
      alert.classList.toggle("danger", low || state.threatNearby);
    }
    this.setText("hud-cargo", `${state.cargo.length} / ${state.capacity}`);
    this.setText("hud-value", TEXT.hud.cargoValue(state.pendingValue));
    this.setText(
      "hud-lives",
      `${"♥ ".repeat(Math.floor(state.lives)).trim()}${state.lives % 1 ? " ◐" : ""}`.trim() || "—",
    );
    this.setText("hud-coins", TEXT.hud.coins(state.coins));
    // Cargo pills are rebuilt only when the cargo changes, not every frame.
    const items = this.root.querySelector("#hud-items");
    const cargoKey = state.cargo.map((item) => item.pickupId).join(",");
    if (items && items.dataset.cargo !== cargoKey) {
      items.dataset.cargo = cargoKey;
      items.innerHTML = state.cargo
        .map((item) => `<span title="${esc(item.name)}">${esc(item.shortName)}</span>`)
        .join("");
    }
  }

  shopItem(state, id) {
    const rule = SHOP[id];
    const text = TEXT.dock.products[id];
    const descriptionArgs = { fins: PLAYER.finMultiplier, capacity: state.capacity, oxygen: OXYGEN.upgradePercent };
    const maxed = isMaxed(state, id);
    const missing = missingCoins(state, id);
    const missingNote =
      !maxed && missing > 0 ? `<small class="shop-missing">${TEXT.dock.missing(missing)}</small>` : "";
    return `<article class="shop-item"><div><strong>${text.title}</strong><p>${text.description(descriptionArgs[id])}</p>${missingNote}</div><button data-action="buy" data-item="${id}" ${maxed || missing > 0 ? "disabled" : ""}>${maxed ? TEXT.dock.max : TEXT.dock.price(rule.price)}</button></article>`;
  }

  showDock(state) {
    const d = TEXT.dock;
    const cargo = state.cargo.length ? state.cargo.map((item) => esc(item.name)).join(" · ") : d.noCargo;
    const body = `<header class="dock-header"><div><span class="eyebrow">${d.eyebrow}</span><h2 id="dock-heading">${d.title}</h2><p>${d.subtitle}</p></div><div class="dock-oxygen"><span class="eyebrow">${d.tank}</span><b>${percent(state.oxygen)}%</b><div class="mini-progress"><i style="width:${percent(state.oxygen)}%"></i></div></div></header><div class="dock-summary"><span>${d.coins} <b>${state.coins}</b></span><span>${d.lives} <b>${state.lives}</b></span><span>${d.area} <b>${d.areaClean(state.cleanPercent)}</b></span><span>${d.cargo} <b>${d.cargoSummary(state.cargo.length, state.pendingValue)}</b></span></div><div class="trade-row"><div><span class="eyebrow">${d.cargoTitle}</span><p>${cargo}</p></div><button class="primary-button compact" data-action="sell" ${state.cargo.length ? "data-autofocus" : "disabled"}>${d.sell(state.pendingValue)}</button></div><div class="shop-title"><span class="eyebrow">${d.upgrades}</span><span>${d.upgradesKept}</span></div><div class="shop-grid">${SHOP_ORDER.map((id) => this.shopItem(state, id)).join("")}</div><footer class="dock-footer"><span>${d.footer(OXYGEN.refillSeconds)}</span><button class="primary-button compact" data-action="close-panel" ${state.cargo.length ? "" : "data-autofocus"}>${d.continue}</button></footer>`;
    this.render("dock", `<div class="dock-scrim">${this.dialog("dock-heading", "dock-panel", body)}</div>`);
  }

  updateDockOxygen(oxygen) {
    const value = this.root.querySelector(".dock-oxygen b");
    const meter = this.root.querySelector(".dock-oxygen .mini-progress i");
    if (value) value.textContent = `${percent(oxygen)}%`;
    if (meter) meter.style.width = `${percent(oxygen)}%`;
  }

  setPickupProgress(progress, name) {
    let node = this.root.querySelector("#pickup-progress");
    if (!node && progress > 0) {
      node = document.createElement("div");
      node.id = "pickup-progress";
      node.className = "pickup-progress";
      node.setAttribute("role", "progressbar");
      node.innerHTML = "<span></span><i></i>";
      this.root.querySelector(".hud")?.append(node);
    }
    if (!node) return;
    const value = Math.max(0, Math.min(100, progress * 100));
    node.querySelector("span").textContent = TEXT.hud.collecting(name);
    node.querySelector("i").style.width = `${value}%`;
    node.setAttribute("aria-valuenow", String(Math.round(value)));
    node.hidden = progress <= 0;
  }

  // ---- Pause menu (spec/menu.md): resume, settings, area restart, quit with confirmation --------

  pauseBody(state, view) {
    const p = TEXT.pause;
    if (view === "settings") return this.settingsBody({ inGame: true });
    if (view === "confirm") {
      return `<span class="eyebrow">${p.confirmEyebrow}</span><h2 id="pause-heading">${p.confirmTitle}</h2><p>${p.confirmText(state.cargo.length, state.pendingValue)}</p><button class="primary-button danger-button" data-action="confirm-quit">${p.confirmQuit}</button><button class="text-button" data-action="back" data-autofocus>${p.cancel}</button>`;
    }
    return `<span class="eyebrow">${p.eyebrow}</span><h2 id="pause-heading">${p.title}</h2><p>${p.summary(state.cargo.length, state.pendingValue)}</p><button class="primary-button" data-action="resume" data-autofocus>${p.resume}</button><button class="text-button" data-action="open-settings">${p.settings}</button><button class="text-button" data-action="restart-area">${p.restart}</button><button class="text-button" data-action="open-quit">${p.quit}</button>`;
  }

  /** Shows a pause view on top of the HUD: "main", "settings" or "confirm". */
  showPause(state, view = "main") {
    this.root.querySelector(".pause-scrim")?.remove();
    const heading = view === "settings" ? "settings-heading" : "pause-heading";
    this.root.insertAdjacentHTML(
      "beforeend",
      `<div class="pause-scrim">${this.dialog(heading, "menu-card pause-card", this.pauseBody(state, view))}</div>`,
    );
    this.view = "pause";
    this.pauseView = view;
    this.focusDialog();
  }

  /** Removes the pause layer (if any) so the HUD underneath is visible and clickable again. */
  hidePause() {
    if (!this.pauseView && !this.root.querySelector(".pause-scrim")) return;
    this.root.querySelector(".pause-scrim")?.remove();
    this.pauseView = null;
  }

  showGameOver(state) {
    this.clearToast();
    const e = TEXT.end;
    this.render(
      "gameOver",
      `<div class="screen modal-screen">${this.dialog("end-heading", "menu-card end-card", `<span class="eyebrow">${e.gameOverEyebrow}</span><h1 id="end-heading">${e.gameOverTitle}</h1><p>${e.gameOverText(state.cleanPercent)}</p><p class="end-stats">${e.coinsKept} <b>${state.coins}</b></p><button class="primary-button" data-action="restart" data-autofocus>${e.newGame}</button><button class="text-button" data-action="return-menu">${e.menu}</button>`)}</div>`,
    );
  }

  showWin(state) {
    const e = TEXT.end;
    this.render(
      "win",
      `<div class="screen modal-screen">${this.dialog("end-heading", "menu-card end-card", `<span class="eyebrow">${e.winEyebrow}</span><h1 id="end-heading">${e.winTitle}</h1><p>${e.winText}</p><p class="end-stats">${e.soldTrash} <b>${e.items(state.delivered.size)}</b> · Coin <b>${state.coins}</b></p><button class="primary-button" data-action="return-menu" data-autofocus>${e.menu}</button>`)}</div>`,
    );
  }

  toast(message, danger = false) {
    if (!this.toastRoot) return;
    this.toastRoot.innerHTML = `<div class="toast ${danger ? "is-danger" : ""}">${esc(message)}</div>`;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastRoot.innerHTML = "";
    }, 3000);
  }

  clearToast() {
    clearTimeout(this.toastTimer);
    this.toastTimer = 0;
    if (this.toastRoot) this.toastRoot.innerHTML = "";
  }

  /** Short red screen flash when the cat is hurt (spec/cat.md). */
  flashDamage() {
    if (!this.flashElement) return;
    this.flashElement.classList.remove("is-active");
    void this.flashElement.offsetWidth; // restart the CSS animation
    this.flashElement.classList.add("is-active");
  }

  setText(id, value) {
    const node = this.root.querySelector(`#${id}`);
    if (node && node.textContent !== value) node.textContent = value;
  }

  setWidth(id, value) {
    const node = this.root.querySelector(`#${id}`);
    if (node) node.style.width = `${value}%`;
  }
}
