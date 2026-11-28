import { DEBUG, DIFFICULTIES, OXYGEN, PLAYER, SHOP } from "../config/tuning.js";

const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

export default class GameUi {
  constructor(root, toastRoot, audio) {
    this.root = root; this.toastRoot = toastRoot; this.audio = audio; this.toastTimer = 0;
    this.actions = {}; this.actionsOwner = null;
    root.addEventListener("click", (event) => this.handleClick(event));
    root.addEventListener("input", (event) => this.handleInput(event));
    root.addEventListener("change", (event) => this.handleInput(event));
  }

  /** The active scene supplies the full action set; buttons without a handler do nothing. */
  setActions(owner, actions) { this.actionsOwner = owner; this.actions = actions; }
  clearActions(owner) { if (this.actionsOwner !== owner) return; this.actionsOwner = null; this.actions = {}; }

  handleClick(event) {
    const button = event.target.closest("[data-action]"); if (!button || button.disabled) return;
    const action = button.dataset.action;
    if (action === "open-settings") this.showSettings();
    else if (action === "open-guide") this.showGuide();
    else if (action === "close-panel") this.actions.closePanel?.();
    else if (action === "resume") this.actions.resume?.();
    else if (action === "pause") this.actions.pause?.();
    else if (action === "start-run") this.actions.startRun?.(this.readMenuSettings());
    else if (action === "sell") this.actions.sell?.();
    else if (action === "buy") this.actions.buy?.(button.dataset.item);
    else if (action === "return-menu") this.actions.returnMenu?.();
    else if (action === "restart") this.actions.startRun?.(this.audio.settings);
    else if (action === "back") this.actions.back?.();
    else if (action === "tutorial-start") this.actions.tutorialStart?.();
    else if (action === "skip-tutorial") this.actions.skipTutorial?.();
    else if (action === "confirm-quit") this.actions.confirmQuit?.();
  }

  handleInput(event) {
    const target = event.target;
    if (target.matches("[name='controls']")) this.audio.updateSettings({ controls: target.value });
    if (target.matches("[name='difficulty']")) this.audio.updateSettings({ difficulty: target.value });
    if (target.matches("[data-setting='musicVolume']")) this.audio.setMusicVolume(Number(target.value) / 100);
    if (target.matches("[data-setting='sfxVolume']")) this.audio.setSfxVolume(Number(target.value) / 100);
  }

  showLoading(progress = 0, message = "Assetek betoltese") {
    this.root.innerHTML = `<div class="screen"><section class="loading-card"><p class="eyebrow">OCEAN MACSKA</p><h1>${esc(message)}</h1><div class="progress-track"><i style="width:${Math.round(progress * 100)}%"></i></div><span>${Math.round(progress * 100)}%</span></section></div>`;
  }

  showMainMenu(settings = this.audio.settings, missingModels = []) {
    const missing = missingModels.length ? `<div class="settings-note">Nem betoltheto modellek (helyettesito doboz): ${esc(missingModels.join(", "))}</div>` : "";
    this.root.innerHTML = `<div class="screen menu-screen"><div class="menu-title"><span class="eyebrow">MERULJ LE · TAKARITSD KI</span><h1>Ocean<span>macska</span></h1><p>Gyujtsd ossze a hulladekot es terj vissza a hajora, mielott elfogy az oxigen.</p></div><section class="menu-card"><label class="field"><span>Nehezseg</span><select name="difficulty">${Object.entries(DIFFICULTIES).map(([key, item]) => `<option value="${key}" ${settings.difficulty === key ? "selected" : ""}>${item.label}</option>`).join("")}</select></label><fieldset class="field controls-choice"><legend>Iranyitas</legend><label><input type="radio" name="controls" value="arrows" ${settings.controls === "arrows" ? "checked" : ""}> Nyilak</label><label><input type="radio" name="controls" value="wasd" ${settings.controls === "wasd" ? "checked" : ""}> WASD</label></fieldset>${missing}<button class="primary-button" data-action="start-run">Uj jatek →</button><div class="menu-actions"><button class="text-button" data-action="open-guide">Rovid utmutato</button><button class="text-button" data-action="open-settings">Beallitasok</button></div></section><div class="menu-hint">E · TARTSD ${PLAYER.pickupHoldMs / 1000} MASODPERCIG A SZEMET FELVETELEHEZ · ${DEBUG.toggleKey} DEBUG (HITBOX + OROK O2/HP)</div></div>`;
  }

  readMenuSettings() {
    const difficulty = this.root.querySelector("[name='difficulty']")?.value ?? this.audio.settings.difficulty;
    const controls = this.root.querySelector("[name='controls']:checked")?.value ?? this.audio.settings.controls;
    this.audio.updateSettings({ difficulty, controls }); return { difficulty, controls };
  }

  showSettings() {
    const s = this.audio.settings;
    this.root.innerHTML = `<div class="screen modal-screen"><section class="menu-card settings-card"><span class="eyebrow">BEALLITASOK</span><h2>Hang es iranyitas</h2><label class="field"><span>Zene hangereje: ${Math.round(s.musicVolume * 100)}%</span><input type="range" min="0" max="100" value="${Math.round(s.musicVolume * 100)}" data-setting="musicVolume"></label><label class="field"><span>Hangeffekt nincs betoltve</span><input type="range" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" data-setting="sfxVolume" disabled></label><div class="settings-note">Kulon hangeffekt fajlok nem allnak rendelkezesre. A fontos veszelyjelzesek lathatoak.</div><button class="primary-button" data-action="back">Vissza</button></section></div>`;
  }

  showGuide() {
    this.root.innerHTML = `<div class="screen modal-screen"><section class="menu-card guide-card"><span class="eyebrow">ROVID UTMUTATO</span><h2>Merulj es takarits</h2><ol><li>Mozogj a nyilakkal vagy WASD-vel. A kamera gorgeti a palyat.</li><li>Allj a szemette targy melle, es tartsd nyomva az E-t ${PLAYER.pickupHoldMs / 1000} masodpercig. Kozben a macska nem mozog; elengedes ujrakezdi a szamlalast.</li><li>Figyeld az oxigent. Ha elfogy, a macska feluszik. A felszin elereseig ${OXYGEN.damageEveryMs / 1000} masodpercenkent ${OXYGEN.damageLives} eletet veszit.</li><li>A hajonal szunetel a jatek. Add el a rakomanyt, vegyel fejlesztest, es toltsd fel az oxigent.</li><li>A Space a macska nezesi iranyaba lovi a szigonyt. Az ${DEBUG.toggleKey} debug modban hitboxokat mutat, es orok oxigent/eleterot ad.</li></ol><div class="settings-note">0-100% oxigenfeltoltes: ${OXYGEN.refillSeconds} masodperc. Alap kapacitas: ${PLAYER.baseCapacity} targy; a zsak ${SHOP.capacity.maxPurchases}-szer duplazhato.</div><button class="primary-button" data-action="back">Vissza</button></section></div>`;
  }

  showHud(state) {
    if (!this.root.querySelector(".hud")) this.root.innerHTML = `<div class="hud"><div class="hud-top"><div class="hud-brand"><span class="brand-mark">≈</span><span>OCEANMACSKA<small id="hud-area"></small></span></div><div class="hud-objective"><span class="eyebrow">TERULET TISZTASAGA</span><strong id="hud-clean">0%</strong><div class="mini-progress"><i id="hud-clean-bar"></i></div></div><button class="hud-pause" data-action="pause" aria-label="Szünet">Ⅱ</button></div><div class="hud-bottom"><div class="status-card"><span class="eyebrow">OXIGEN</span><strong id="hud-oxygen-value">100%</strong><div class="meter oxygen-meter"><i id="hud-oxygen-bar"></i></div><small id="hud-oxygen-alert">BIZTONSAGOS</small></div><div class="status-card cargo-card"><span class="eyebrow">Zsakmany</span><strong id="hud-cargo">0 / 3</strong><small id="hud-value">0 coin ertek</small><div id="hud-items" class="cargo-pills"></div></div><div class="status-card lives-card"><span class="eyebrow">ELETEK</span><strong id="hud-lives">♥ ♥ ♥</strong><small id="hud-coins">0 coin</small></div></div><div class="controls-hint"><kbd>${state.controls === "wasd" ? "W A S D" : "↑ ← ↓ →"}</kbd> MOZGAS <kbd>E</kbd> GYUJTES <kbd>ESC</kbd> SZUNET</div></div>`;
    const oxygen = Math.max(0, Math.round(state.oxygen * 100));
    this.setText("hud-area", state.area.name.toUpperCase()); this.setText("hud-clean", `${state.cleanPercent}%`); this.setWidth("hud-clean-bar", state.cleanPercent);
    this.setText("hud-oxygen-value", `${oxygen}%`); this.setWidth("hud-oxygen-bar", oxygen);
    const alert = this.root.querySelector("#hud-oxygen-alert");
    if (alert) { const threat = Boolean(state.threatNearby); const low = oxygen <= OXYGEN.warningPercent; alert.textContent = oxygen <= OXYGEN.criticalPercent ? "KRITIKUS · FEL A FELSZINRE" : low ? "KEVES AZ OXIGEN" : threat ? "CAPA A KOZELBEN" : "BIZTONSAGOS"; alert.classList.toggle("danger", low || threat); }
    this.setText("hud-cargo", `${state.cargo.length} / ${state.capacity}`); this.setText("hud-value", `${state.pendingValue} coin ertek`);
    this.setText("hud-lives", `${"♥ ".repeat(Math.ceil(state.lives)).trim()}${state.lives % 1 ? "◐" : ""}` || "—"); this.setText("hud-coins", `${state.coins} coin`);
    // Cargo pills are rebuilt only when the cargo changes, not every frame.
    const items = this.root.querySelector("#hud-items"); const cargoKey = state.cargo.map((item) => item.pickupId).join(",");
    if (items && items.dataset.cargo !== cargoKey) { items.dataset.cargo = cargoKey; items.innerHTML = state.cargo.map((item) => `<span title="${esc(item.name)}">${esc(item.shortName)}</span>`).join(""); }
  }

  showDock(state) {
    const products = [["extraLife", "+1 elet", "Egy tovabbi serulest birsz ki", SHOP.extraLife.price], ["fins", "Buvaruszony", `${PLAYER.finMultiplier}x gyorsabb uszas`, SHOP.fins.price], ["harpoon", "Szigony", "Ideiglenesen elkabitja a capat", SHOP.harpoon.price], ["capacity", "Nagyobb zsák", `Kapacitas duplazasa · most ${state.capacity}`, SHOP.capacity.price], ["oxygen", "Nagyobb palack", `+${OXYGEN.upgradePercent}% oxigenkapacitas`, SHOP.oxygen.price]];
    this.root.innerHTML = `<div class="dock-scrim"><section class="dock-panel"><header class="dock-header"><div><span class="eyebrow">SS NORTHSTAR · ADASVETELI PONT</span><h2>Visszateres a hajora</h2><p>A jatek szunetel, az oxigen feltoltodik.</p></div><div class="dock-oxygen"><span class="eyebrow">PALACK</span><b>${Math.round(state.oxygen * 100)}%</b><div class="mini-progress"><i style="width:${Math.round(state.oxygen * 100)}%"></i></div></div></header><div class="dock-summary"><span>Coin <b>${state.coins}</b></span><span>Elet <b>${state.lives}</b></span><span>Terulet <b>${state.cleanPercent}% tiszta</b></span><span>Zsakmany <b>${state.cargo.length} targy · ${state.pendingValue} coin</b></span></div><div class="trade-row"><div><span class="eyebrow">RAKOMANY</span><p>${state.cargo.length ? state.cargo.map((item) => esc(item.name)).join(" · ") : "Nincs eladhato szemét"}</p></div><button class="primary-button compact" data-action="sell" ${state.cargo.length ? "" : "disabled"}>Eladas · +${state.pendingValue} coin</button></div><div class="shop-title"><span class="eyebrow">FEJLESZTESEK</span><span>Vasarlas utan megmaradnak</span></div><div class="shop-grid">${products.map(([id, title, description, price]) => { const rule = SHOP[id]; const maxed = state.upgrades[id] >= rule.maxPurchases; return `<article class="shop-item"><div><strong>${title}</strong><p>${description}</p></div><button data-action="buy" data-item="${id}" ${maxed || state.coins < price ? "disabled" : ""}>${maxed ? "MAX" : `${price} coin`}</button></article>`; }).join("")}</div><footer class="dock-footer"><span>Oxigenfeltoltes 0-100%: ${OXYGEN.refillSeconds} mp. A vilag ezalatt megall.</span><button class="primary-button compact" data-action="close-panel">Folytatas →</button></footer></section></div>`;
  }

  updateDockOxygen(oxygen) { const percent = Math.round(oxygen * 100); const value = this.root.querySelector(".dock-oxygen b"); const meter = this.root.querySelector(".dock-oxygen .mini-progress i"); if (value) value.textContent = `${percent}%`; if (meter) meter.style.width = `${percent}%`; }

  setPickupProgress(progress, name) {
    let node = this.root.querySelector("#pickup-progress");
    if (!node && progress > 0) { node = document.createElement("div"); node.id = "pickup-progress"; node.className = "pickup-progress"; node.innerHTML = "<span></span><i></i>"; this.root.querySelector(".hud")?.append(node); }
    if (!node) return; node.querySelector("span").textContent = `Gyujtes: ${name}`; node.querySelector("i").style.width = `${Math.max(0, Math.min(100, progress * 100))}%`; node.hidden = progress <= 0;
  }

  showPause(state) { this.root.insertAdjacentHTML("beforeend", `<div class="pause-scrim"><section class="menu-card pause-card"><span class="eyebrow">SZUNET</span><h2>Megallt a merules.</h2><p>${state.cargo.length} targy van nalad · ${state.pendingValue} coin var eladasra</p><button class="primary-button" data-action="resume">Folytatas</button><button class="text-button" data-action="confirm-quit">Kilepes a fomenube</button></section></div>`); }
  showGameOver(state) { this.root.innerHTML = `<div class="screen modal-screen"><section class="menu-card end-card"><span class="eyebrow">A MERULES VEGET ERT</span><h1>Elfogyott az eleted.</h1><p>Az aktualis zsakmany elveszett. A terulet ${state.cleanPercent}%-ban tiszta.</p><p class="end-stats">Megtartott coin <b>${state.coins}</b></p><button class="primary-button" data-action="restart">Uj jatek</button><button class="text-button" data-action="return-menu">Fomenü</button></section></div>`; }
  showWin(state) { this.root.innerHTML = `<div class="screen modal-screen"><section class="menu-card end-card"><span class="eyebrow">TERULET MEGTISZTVA</span><h1>Szep munka, kapitany!</h1><p>Az ocean ezen resze ujra tiszta.</p><p class="end-stats">Eladott hulladek <b>${state.delivered.size} targy</b> · Coin <b>${state.coins}</b></p><button class="primary-button" data-action="return-menu">Fomenü</button></section></div>`; }
  toast(message, danger = false) { if (!this.toastRoot) return; this.toastRoot.innerHTML = `<div class="toast ${danger ? "is-danger" : ""}">${esc(message)}</div>`; clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => { this.toastRoot.innerHTML = ""; }, 3000); }
  setText(id, value) { const node = this.root.querySelector(`#${id}`); if (node) node.textContent = value; }
  setWidth(id, percent) { const node = this.root.querySelector(`#${id}`); if (node) node.style.width = `${percent}%`; }
}
