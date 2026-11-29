# 25 – Wiki oldal: az összes játékmodell 3D-ben (`wiki.html`)

## Cél

A játékban szereplő minden modell végigkattintható listában, 3D-ben megtekinthető legyen, a `study/` oldalakhoz hasonló nézegetővel, de a játék saját stílusában. Az oldal:

- buildkor készül el a játékkal együtt (Vite többoldalas build), nincs külön deploy-lépés;
- GitHub Pages alútvonalon fut: `https://mathias-rex.github.io/ocean-cat/wiki.html`;
- a főmenüből egy „Wiki” linkkel érhető el, és onnan vissza is lehet jönni.

## Áttekintés

```
game/
├─ index.html              ← a játék (változatlan)
├─ wiki.html               ← ÚJ: a wiki oldal vázas HTML-je
├─ vite.config.js          ← build.rollupOptions.input: { main, wiki }
└─ src/
   ├─ wiki/
   │  ├─ entries.js        ← a wiki-bejegyzések (16 modell), adatok a tuning.js-ből
   │  ├─ WikiViewer.js     ← Three.js nézegető (egy canvas, saját render loop)
   │  └─ wiki.js           ← oldal-logika: lista, kijelölés, vezérlők, hash
   ├─ styles/wiki.css      ← ÚJ: a játék palettájával megegyező stílus + scrollbar
   ├─ styles/game.css      ← + a.text-button (a menü Wiki linkjéhez)
   ├─ i18n/hu.js           ← + menu.wiki: "Wiki"
   └─ ui/GameUi.js         ← + <a class="text-button" href="./wiki.html"> a főmenüben
```

A wiki **nem indít Phaser játékot**: csak Three.js-t használ, egyetlen canvassal és egyetlen saját render loop-pal (`renderer.setAnimationLoop`). Ez kisebb csomagot és egyszerűbb életciklust ad, a játék kódját nem érinti. A Three.js/GLTFLoader a játék meglévő függőségei (`three 0.179.1`), új csomag nem kell.

## 1. Többoldalas build (`vite.config.js`)

A Vite alapból csak az `index.html`-t építi. A `wiki.html` bevételéhez meg kell adni a bemeneteket:

```js
build: {
  assetsInlineLimit: 0,
  // Két oldal: a játék (index.html) és a modell-wiki (wiki.html, a <base>wiki.html címen).
  rollupOptions: {
    input: { main: "index.html", wiki: "wiki.html" },
  },
},
```

- A `base` változatlan (`"./"`), a GitHub Pages workflow továbbra is `--base=/ocean-cat/` értéket ad át. Ezzel a `dist/wiki.html` a `/ocean-cat/wiki.html` címen szolgálódik ki, és az eszközei `/ocean-cat/assets/…` alatt vannak.
- A két oldal **közös csomagrészt** használ (`tuning-*.js`: a hangolási táblák és a modell-URL-ek), tehát a közös kód nem duplázódik.
- A GLB-fájlok hash-elt néven kerülnek a `dist/assets/` alá (`assetsInlineLimit: 0`), és mindkét oldal ugyanazt az URL-t használja, tehát a böngésző egyszer tölti le.
- A workflow (`.github/workflows/deploy-pages.yml`) **nem változott**: továbbra is `game/dist`-et publikál, abban benne van a `wiki.html`.

## 2. A bejegyzések (`src/wiki/entries.js`)

Egy bejegyzés = egy modell. A méret, a szemét értéke és a szigony ára **ugyanazokból a táblákból jön, mint a játékban** (`MODEL_SPECS`, `ITEM_DEFINITIONS`, `SHOP`), így a wiki nem térhet el a játéktól. A modell URL-je a `MODEL_URLS`-ből jön (`src/assets.js`), tehát nincs másolt fájl.

```js
import { MODEL_URLS } from "../assets.js";
import { ITEM_DEFINITIONS, MODEL_SPECS, SHOP } from "../config/tuning.js";

const DEFINITIONS = [
  { id: "ship", category: "vehicle", name: "SS Northstar", note: "…" },
  { id: "bag", category: "trash", name: "Műanyag zacskó", note: "…", item: "bag" },
  { id: "phone", category: "trash", name: "Mobiltelefon", note: "…", item: "phone", rotationX: -Math.PI / 2 },
  { id: "harpoon", category: "gear", name: "Szigonypuska", note: "…", price: SHOP.harpoon.price },
  // …
];

export const WIKI_ENTRIES = Object.freeze(
  DEFINITIONS.map((definition) => {
    const spec = MODEL_SPECS[definition.id];
    return Object.freeze({
      ...definition,
      categoryLabel: CATEGORIES[definition.category],
      url: MODEL_URLS[definition.id],
      meters: spec.meters,
      anchor: spec.anchor ?? "center",
      value: definition.item ? trashValue.get(definition.item) : undefined,
    });
  }),
);
```

Mezők:

| Mező | Jelentés |
| --- | --- |
| `id` | a `MODEL_URLS` és a `MODEL_SPECS` kulcsa (egyben az URL-hash: `wiki.html#shark`) |
| `category` | `vehicle`, `character`, `enemy`, `trash`, `gear`, `decor`; a `CATEGORIES` ad magyar címkét és a lista sorrendjét |
| `name`, `note` | megjelenő név és leírás (magyar) |
| `item` | szemétnél az `ITEM_DEFINITIONS` azonosítója, ebből jön az érték (coin) |
| `price` | felszerelésnél a bolti ár |
| `rotationX` | a játék saját átorientálása (a telefon fekve exportált, a játék függőlegesre állítja) |
| `anchor` | `"bottom"` (a tengerfenékre ülő dekoráció és a hajó) vagy `"center"` (lebegő modellek) |

A 16 bejegyzés pontosan a `MODEL_URLS` 16 kulcsa. A `diver-cat.glb` és a statikus `swimming-cat.glb` **nincs** benne, mert a játék nem tölti be őket.

### Új modell felvétele

1. `src/assets.js`: `import …Url from "../../assets/….glb?url"`, és a `MODEL_URLS`-be a kulcs.
2. `src/config/tuning.js`: a `MODEL_SPECS`-be a méret (és az esetleges `anchor`/`rotationX`).
3. `src/wiki/entries.js`: egy elem a `DEFINITIONS`-be (és egy új kategória a `CATEGORIES`-be, ha kell).

## 3. A nézegető (`src/wiki/WikiViewer.js`)

Egyetlen osztály, amely a canvasra rajzol. Fő elemei:

- **Betöltés és gyorsítótár.** A `load(entry)` egy `Map`-ben tárolja a Promise-t, így egy modell csak egyszer töltődik. Hibánál a cache-bejegyzést törli, hogy újra lehessen próbálni. A `show(entry)` egy `Symbol` tokennel védi a versenyhelyzetet: ha közben másik modellt választanak, a lassabban érkező régi eredmény eldobódik.
- **Méretezés.** A `prepare()` a modellt úgy skálázza, hogy a **leghosszabb oldala a játék méterértéke** legyen (1 egység = 1 m). A modell alja a `y = 0` rácsra kerül, vízszintesen középre. A lebegő modellek (`anchor !== "bottom"`) a rács fölé emelkednek és finoman lebegnek (`frame()`); a hajó és a dekoráció a rácson áll.
- **Kamera.** Orbit (húzás), görgős zoom a `fitDistance` 0,35–3,5-szörösén belül. A `computeFitDistance()` a függőleges és a vízszintes látószög kisebbikéből számol, ezért keskeny képernyőn is belefér a modell. Átméretezéskor (`resize()`) a nézet **nem áll vissza**, csak a távolság arányosan újraszámolódik.
- **Segédek.** Forgóasztal, méteres rács (a lépcső a modellmérethez igazodik: 5 cm … 5 m), 1,1 m-es átlátszó macska-kapszula a léptékhez, drótváz, animációlejátszás (`AnimationMixer`, klipválasztó, szünet).
- **Életciklus.** `dispose()`: leállítja a loopot, leveszi az eseménykezelőket (`cleanups`), felszabadítja a geometriát, az anyagokat és a textúrákat, majd a renderert.

```js
this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
this.renderer.setAnimationLoop(() => this.frame());
```

A `WebGLRenderer` létrehozása `try/catch`-ben van a `wiki.js`-ben: ha a WebGL nem elérhető, az állapotsor ezt írja ki, és az oldal nem dől össze.

## 4. Az oldal logikája (`src/wiki/wiki.js`)

- `buildList()` kategóriánként csoportosított gombokat épít (`<section class="wiki-group">` + `<h2>` + `<button class="wiki-item">`). A név és a méret `textContent`-tel kerül be, nem `innerHTML`-lel.
- `select(id)`: aktív állapot (`is-active`, `aria-current`), URL-hash (`history.replaceState`), adatpanel kitöltése, majd `viewer.show()`. Betöltés közben az állapotsor „Betöltés…”, hibánál a hibaüzenet látszik.
- **Hash-navigáció.** `wiki.html#cat` közvetlenül a macskát nyitja; ismeretlen hash esetén az első bejegyzés jelenik meg. A `hashchange` esemény is kezelve van.
- **Előtöltés.** A kiválasztott modell után `requestIdleCallback`-ben (vagy 800 ms-os `setTimeout` tartalékkal) az összes többi modell betöltődik a háttérben, így a későbbi kattintások azonnaliak. (Összesen kb. 11 MB; ez volt a kért működés.)
- A kapcsolók (`toggleButton`) `aria-pressed`-et állítanak; az animáció-kapcsoló `is-on` = játszik.

### Adatpanel

Méret (leghosszabb oldal), a macskához viszonyított arány, a befoglaló doboz (X × Y × Z), érték vagy ár, háromszögszám, és – ha a modellnek vannak klipjei (macska, cápa, tengeri sün) – animációválasztó.

## 5. Kinézet (`src/styles/wiki.css`)

A játék `game.css`-éből átvett értékek: háttér `radial-gradient(ellipse at 50% 5%, #12516a 0, #082b3b 48%, #041923 100%)`, kártyák `#092f40ed` háttérrel, `1px solid #b8ffff35` kerettel, 20 px lekerekítéssel és `0 24px 80px #00121c88` árnyékkal, mentazöld kiemelés `#81e5d5`, szövegszínek `#eef9f8` / `#b7d4d6`, betűk **DM Sans** (törzs) és **Space Grotesk** (címek). Az `eyebrow` címke azonos a játék menüjével.

Elrendezés: három oszlop (`250px | 1fr | 300px`) – lista, 3D nézet, adatpanel. 1000 px alatt egyoszlopos: a 3D nézet kerül felülre (`order: -1`), a lista kategóriánként tördelt gombsor lesz, a panelek nem ragadnak (`position: static`).

### Scrollbar

A lista panel (`.wiki-list-panel`) és az adatpanel (`.wiki-info`) magasságkorlátos és önállóan görgethető (`position: sticky; max-height: calc(100vh - 150px); overflow-y: auto; overscroll-behavior: contain`), így hosszú lista mellett is látszik a 3D nézet. Minden görgethető elem scrollbarja a játék palettájával stílusozott:

```css
* {
  scrollbar-width: thin;
  scrollbar-color: #4fb9ad #06232f;          /* Firefox */
}
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-track { background: #06232f; border-radius: 999px; }
::-webkit-scrollbar-thumb {
  background: #3a9d93;
  border: 2px solid #06232f;
  border-radius: 999px;
}
::-webkit-scrollbar-thumb:hover { background: #81e5d5; }
```

Ez a szabály csak a wiki oldalon érvényes (a `wiki.css` csak a `wiki.html`-ben töltődik); a játék saját felülete nem változott.

## 6. Belépés a főmenüből

`src/ui/GameUi.js`, `showMainMenu`: a `.menu-actions` sorba a „Beállítások” után egy hivatkozás került. **Relatív** `href` kell (`./wiki.html`), hogy GitHub Pages alútvonalon is jó legyen; abszolút `/wiki.html` a `/ocean-cat/` alatt elromlana.

```js
<button class="text-button" data-action="open-settings">${TEXT.menu.settings}</button>
<a class="text-button" href="./wiki.html">${TEXT.menu.wiki}</a>
```

- Szöveg: `src/i18n/hu.js` → `menu.wiki: "Wiki"` (a szabály szerint minden felhasználói szöveg a szótárban van).
- A link sima navigáció (nem `data-action`), a játék állapota ilyenkor eldobódik; a wikiről a „← Vissza a játékhoz” (`href="./"`) tölti újra a játékot.
- `src/styles/game.css`: `a.text-button` – nincs aláhúzás, a gombokkal azonos betűsúly és színváltás hover-re.

## Ellenőrzés

```sh
cd game
npm run lint
MSYS_NO_PATHCONV=1 npx vite build --base=/ocean-cat/   # Git Bash alatt a prefix kell, különben a base elromlik
grep -o 'src="[^"]*"' dist/wiki.html                   # /ocean-cat/assets/wiki-….js
npx vite preview --host 127.0.0.1 --port 4177 --base=/ocean-cat/
# böngészőben: http://127.0.0.1:4177/ocean-cat/wiki.html#shark
```

Böngészőben nézd meg: a lista minden eleme betölt és a modell forog; a cápánál/macskánál/sünnél megjelenik az animációválasztó és a klip fut; a „Macska-lépték” és a „Drótváz” kapcsoló működik; a lista és az adatpanel görgethető, a scrollbar mentazöld; a konzolban nincs saját hiba.

## Buktatók

- **Git Bash és a `--base`**: a `--base=/ocean-cat/` argumentumot az MSYS elérési útként „lefordítja” (`/Program Files/Git/ocean-cat/…`). Futtasd `MSYS_NO_PATHCONV=1` előtaggal, vagy PowerShellből. A GitHub Actions Linuxon fut, ott ez nem gond.
- **`vite preview` base**: a preview a konfig `base: "./"` értékét használja, ha nem adod át a `--base`-t; a `/ocean-cat/…` eszközök ilyenkor nem találhatók.
- **Új oldal = új `input`**: ha később még egy HTML oldal kerül a `game/` alá, a `rollupOptions.input`-ba is fel kell venni, különben nem kerül a `dist/`-be.
- **Relatív linkek**: a játékból és a wikiből egymásra mutató hivatkozások mindig relatívak (`./wiki.html`, `./`).
- **Két canvas ne éljen egyszerre**: a wiki nem indít Phaser játékot; ne importáld a `main.js`-t a wikibe.
- **Memória**: az előtöltés ~11 MB-ot tart a gyorsítótárban. Ha ez gond lenne, a `wiki.js` végén lévő `idle(...)` blokk törlésével visszaállítható a kattintásra töltés (a `load()` ettől még cache-el).
- **Új modell méret nélkül**: ha a `MODEL_SPECS`-ben nincs a kulcs, az `entries.js` indításkor hibával elszáll – ez szándékos, így a wiki és a játék nem csúszhat szét.
