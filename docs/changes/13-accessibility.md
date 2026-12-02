# 13 – Hozzáférhetőség: dialógusok, fókusz, Tab-csapda, Escape

## Cél (AGENTS.md, spec/controls.md)

A menük billentyűzettel és mutatóeszközzel is kezelhetők legyenek, a fontos jelzések látszódjanak és a képernyőolvasó is értse őket.

## 1. Minden panel dialógus

```js
// game/src/ui/GameUi.js
dialog(id, className, body) {
  return `<section class="${className}" role="dialog" aria-modal="true" aria-labelledby="${id}">${body}</section>`;
}

// használat: a címsor id-je egyezik az aria-labelledby-jal
this.dialog("dock-heading", "dock-panel", `<h2 id="dock-heading">${TEXT.dock.title}</h2>...`);
```

A főmenü kártyájának címe vizuálisan rejtett:

```css
.visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden;
  clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
```

## 2. Kezdeti fókusz

Minden képernyőváltás a `render()`-en megy át, ami a legfelső dialógusban a `[data-autofocus]` elemre, vagy ha nincs ilyen, az első fókuszálható elemre teszi a fókuszt:

```js
const FOCUSABLE = "button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])";

render(view, html) {
  this.view = view;
  this.pauseView = null;
  this.root.innerHTML = html;
  this.focusDialog();
}

focusDialog() {
  const dialogs = this.root.querySelectorAll("[role='dialog']");
  const dialog = dialogs[dialogs.length - 1];
  if (!dialog) {                                   // HUD: a fókusz ne maradjon a UI-ban
    if (this.root.contains(document.activeElement)) document.activeElement.blur();
    return;
  }
  (dialog.querySelector("[data-autofocus]") ?? dialog.querySelector(FOCUSABLE))?.focus();
}
```

Melyik gomb kapja a fókuszt:

| Képernyő | `data-autofocus` |
|---|---|
| Főmenü | „Új játék” |
| Szünet | „Folytatás” |
| Kilépés-megerősítés | „Mégse” (biztonságos alapértelmezés) |
| Hajó-menü | „Eladás”, ha van rakomány, különben „Folytatás” |
| Game over | „Új játék” |
| Beállítások | zene csúszka |

## 3. Tab-csapda

```js
// konstruktor: root.addEventListener("keydown", (event) => this.trapFocus(event));
trapFocus(event) {
  if (event.key !== "Tab") return;
  const dialogs = this.root.querySelectorAll("[role='dialog']");
  const dialog = dialogs[dialogs.length - 1];
  if (!dialog) return;
  const items = [...dialog.querySelectorAll(FOCUSABLE)];
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}
```

## 4. Escape mindenhol visszalép

- **Játék közben:** `PlayScene.handleEscape()` – szünet → alnézetből vissza → folytatás ([10](10-pause-menu-and-settings.md)).
- **Főmenü:** az útmutató és a beállítások Escape-re bezárulnak:

```js
// MenuScene.create()
const onKeyDown = (event) => {
  if (event.code === "Escape" && app.ui.view !== "menu") showMenu();
};
window.addEventListener("keydown", onKeyDown);
this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener("keydown", onKeyDown));
```

## 5. Billentyűütközés a játék és a menü között

- A `Space` a lövés. Ha viszont egy menügomb van fókuszban, a `Space` a gombot nyomja meg. Az `InputController` ezért nem veszi a játékhoz azokat a billentyűket, amelyek UI-vezérlőn érkeznek:

```js
const onUiControl = event.target instanceof Element && Boolean(event.target.closest("button, input, select"));
if (event.code === "Space" && !onUiControl) { event.preventDefault(); if (!event.repeat) this.firePressed = true; }
```

- Játék közben a HUD szünet-gombjáról minden képkockán levesszük a fókuszt, különben egy egérkattintás után a `Space` a szünetet nyomná meg:

```js
// GameUi.showHud()
if (this.root.contains(document.activeElement)) document.activeElement.blur();
```

## 6. Látható fókusz és élő régiók

```css
#ui-root :focus-visible { outline: 3px solid #ffe08a; outline-offset: 3px; }
```

```html
<small id="hud-oxygen-alert" role="status" aria-live="polite">…</small>   <!-- oxigén/cápa figyelmeztetés -->
<section class="loading-card" role="status" aria-live="polite">…</section>
<div id="pickup-progress" role="progressbar" aria-valuenow="…">…</div>
```

Az `aria-live` régióba csak akkor írunk, ha a szöveg tényleg változott (`if (alert.textContent !== text)`), különben a képernyőolvasó minden képkockán felolvasná.

A sérülés-villanás `prefers-reduced-motion` esetén szinte azonnal lefut ([11](11-gameplay-spec-alignment.md)).

## Ellenőrzés

Csak billentyűzettel: Tab a főmenüben → Enter „Új játék” → Esc szünet → Tab/Shift+Tab körbejár a szünetmenüben → Enter „Beállítások” → Esc vissza → Esc folytatás.
