# Óceánmacska

Böngészőben futó 2D/3D kalandjáték egy búvármacskáról, aki a hajóról merül le, hogy összegyűjtse az óceán szemetét. A mélyebb területek értékesebb zsákmányt és több veszélyt (cápák, tengeri sünök) rejtenek, az oxigén pedig korlátozza a merülés hosszát. A zsákmányt a hajón lehet pénzre váltani, oxigént tölteni és fejlesztéseket (például szigonyt) vásárolni. A cél az óceán megtisztítása.

**Játék:** <https://mathias-rex.github.io/ocean-cat/>

## Készítők

- Lilla
- Zélia
- Krisztián

## Technológia

- [Phaser](https://phaser.io/) 3.90: jelenetek, játékciklus és világobjektumok
- [Three.js](https://threejs.org/) 0.179: a modellek megjelenítése (GLB)
- [Vite](https://vite.dev/) 6.4: fejlesztői szerver és build
- Blender: a 3D modellek forrása (`assets/*.blend`, `assets/scripts/`)
- GitHub Pages: a `main` ágra pusholt változások automatikusan települnek

## Felhasznált eszközök és MI-modellek

A projekt MI-támogatással készült.

**Modellek és szerepük**

- **ChatGPT** (VS Code-ban): a specifikáció elkészítése és finomítása, valamint a Blenderes modellezés
- **Claude Sonnet és Opus** (Antigravity): a kódolás
- **Suno AI**: zene generálása

**Blender**

- [Blender](https://www.blender.org/) a 3D modellezéshez, [Blender MCP](docs/blender-mcp.md) a modellezés MI-vezérléséhez
- [blender-skills](https://github.com/el4cteo/blender-skills): Blenderes MI-skillek

**Phaser**

- [phaser4-gamedev](https://github.com/yakoub-ai/phaser4-gamedev): Phaser fejlesztési skillek
- [phas3d](https://github.com/phaserjs/phas3d): Phaser és Three.js összekapcsolása

## Futtatás

Node.js szükséges.

```sh
cd game
npm install
npm run dev
```

Egyéb parancsok a `game/` könyvtárban: `npm run build`, `npm test`, `npm run lint`, `npm run format`.

Irányítás: nyilak vagy WASD az úszáshoz, `E` nyomva tartása a szemét felvételéhez, `Space` a szigony kilövéséhez, `F2` a debug módhoz.

## A projekt felépítése

| Könyvtár / fájl | Tartalom |
| --- | --- |
| `.claude/` | A Claude Code helyi beállításai (`settings.local.json`, például a Blender MCP szerver engedélyezése); gépenkénti, nem kerül a repóba |
| `assets/` | 3D modellek (`.blend` és `.glb`) és a Blenderes szkriptek |
| `docs/` | Dokumentáció: a `changes/` a `game/` változásnaplója témánkénti, megismételhető leírásokkal; a `blender-mcp.md` a Blender MCP beállítása |
| `game/` | A játék forráskódja (Phaser + Three.js + Vite); a build kimenete a `game/dist/` |
| `music/` | Menü-, játék- és game over zene |
| `plans/` | Megvalósítási tervek; a `game-implementation.md` az első verzió (v1.0) részletes terve |
| `review/` | Kódátvizsgálások; a `game-architecture-review.md` a v1.0 architekturális átvizsgálása, erre épült a refaktor |
| `spec/` | A játék specifikációja, ez a viselkedés forrása |
| `study/` | Kísérletek és technikai tanulmányok. Modellenként külön Vite-os Phaser/Three.js nézegető (`study/<modell>/`), az `all-assets/` az összes modellt egyszerre mutatja, a `cat-anim/` a macska riggelését és úszóanimációját kísérletezi ki |

## Dokumentáció

- [Játékspecifikáció](spec/README.md)
- [A `game/` részletei](game/README.md)
- [Változásnapló](docs/changes/README.md)
- [Megvalósítási terv (v1.0)](plans/game-implementation.md)
- [Architekturális átvizsgálás](review/game-architecture-review.md)
- [Blender MCP beállítása](docs/blender-mcp.md)
- [Útmutató MI-ügynököknek](AGENTS.md)
- [Utasítások a Claude Code-nak](CLAUDE.md): az `AGENTS.md` közös szabályaira mutat, és összefoglalja a `spec/`, `game/`, `study/` szerepét
