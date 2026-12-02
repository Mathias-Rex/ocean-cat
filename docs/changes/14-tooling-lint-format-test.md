# 14 – Eszközök: ESLint, Prettier, Vitest

## Telepítés (már megtörtént)

```sh
cd game
npm install -D eslint@9 @eslint/js@9 globals prettier vitest eslint-config-prettier
```

A `package.json`-ban a verziók **pontosan** vannak rögzítve (`^` nélkül), a meglévő függőségekhez igazodva.

```json
"scripts": {
  "dev": "vite --host 127.0.0.1",
  "build": "vite build",
  "preview": "vite preview --host 127.0.0.1",
  "lint": "eslint .",
  "format": "prettier --write .",
  "format:check": "prettier --check .",
  "test": "vitest run",
  "test:watch": "vitest"
}
```

## Konfigurációk

```js
// game/eslint.config.js (flat config, ESLint 9)
import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";

export default [
  { ignores: ["dist/", "node_modules/"] },
  js.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.browser } },
    rules: { "no-unused-vars": ["error", { argsIgnorePattern: "^_" }] }, // _deltaSeconds stb. megengedett
  },
  { files: ["tests/**/*.js", "*.config.js"], languageOptions: { globals: { ...globals.node } } },
  prettier, // kikapcsolja a Prettierrel ütköző stílusszabályokat
];
```

```json
// game/.prettierrc.json
{ "printWidth": 120, "singleQuote": false, "trailingComma": "all" }
```

```
# game/.prettierignore
dist/
node_modules/
package-lock.json
```

```js
// game/vite.config.js – a Vitest ugyanezt a fájlt olvassa
test: {
  environment: "node",               // tiszta logika; a DOM/WebGL részeket böngészőben ellenőrizzük
  include: ["tests/**/*.test.js"],
},
```

A teljes `game/` mappa egyszer át lett formázva Prettierrel (a korábbi, több utasítást egy sorba sűrítő kód is).

## Tesztek

| Fájl | Mit fed le |
|---|---|
| `tests/collision.test.js` | forgó ellipszis-ütközés, körök, hitbox-offset forgatása és tükrözése |
| `tests/rules.test.js` | `RunState`, háló tartalma, `Shop` (hiányzó coin, korlát), `OxygenSystem` |
| `tests/layout-and-orientation.test.js` | dekorációs síkok és átfedésmentesség (seedelt véletlennel), `SwimOrientation` |

**Új teszt mintája** – tiszta modulhoz, determinisztikus véletlennel:

```js
import { describe, expect, it } from "vitest";
import { layoutDecorations } from "../src/world/decorationLayout.js";

function seededRandom(seed) {
  let value = seed;
  return () => { value = (value * 16807) % 2147483647; return (value - 1) / 2147483646; };
}

describe("layoutDecorations", () => {
  it("never puts a decoration in the play plane", () => {
    const placements = layoutDecorations({ boatX: 1920, random: seededRandom(42) });
    expect(placements.every((p) => p.renderZ !== 0)).toBe(true);
  });
});
```

**Mit érdemes tesztelni:** olyan modult, amely nem nyúl a DOM-hoz és nem hoz létre WebGL-renderert. Ha egy logika a scene-ben van, előbb emeld ki tiszta függvénybe (lásd `Shop.js`, `decorationLayout.js`, `state/items.js`).

**Buktató:** a `tuning.js` `import.meta.env.DEV`-et használ, ezért a teszteket Vitesttel futtasd, ne sima `node`-dal.

## Munkafolyamat

```sh
npm run format   # formázás
npm run lint     # 0 hiba kell
npm test         # minden teszt zöld
npm run build    # a Pages workflow ezt futtatja
```

A GitHub Pages workflow (`.github/workflows/deploy-pages.yml`) jelenleg csak buildel. A lint és a tesztek CI-be kötése a [15](15-remaining-work.md) része.
