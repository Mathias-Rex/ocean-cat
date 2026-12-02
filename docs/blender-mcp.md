# Blender MCP beállítása

A Blender MCP asset-gyártó eszköz (lásd `AGENTS.md`); a böngészős játék nem függ tőle. Két konfigurációs fájl van a repó gyökerében:

| Fájl | Mire való |
|---|---|
| `.mcp.json` | Az aktív beállítás. A repó saját `.venv` mappájában lévő szervert indítja, **relatív útvonallal**. |
| `.mcp.example.json` | Alternatíva `.venv` nélkül: a szervert a `uvx` futtatja. Ha ezt szeretnéd, másold át a tartalmát a `.mcp.json`-ba (ne commitold a cserét). |

## 1. lehetőség: `.venv` a repóban (alapértelmezés, Windows)

```json
{ "mcpServers": { "blender": { "command": ".venv/Scripts/mcp-for-blender.exe", "args": [] } } }
```

- A relatív útvonal a Claude Code **indítási mappájához** képest értendő, ezért a Claude Code-ot mindig a repó gyökeréből indítsd (`C:\...\ocean-cat`), ne a `game/` vagy más almappából.
- A `.venv` nincs a gitben (`.gitignore`). Hozd létre a repó gyökerében, és telepítsd bele a szervert. Uv-vel például:

  ```sh
  uv venv .venv
  uv pip install --python .venv mcp-for-blender
  ```

  Utána a `.venv/Scripts/mcp-for-blender.exe` fájlnak léteznie kell. A pontos csomagot és verziót a Blender MCP-t elsőként beállító csapattag (Krisztián) tudja megerősíteni.
- macOS/Linux alatt az útvonal `.venv/bin/mcp-for-blender`. Ezt helyben írd át, és ne commitold.

## 2. lehetőség: `uvx` (nincs `.venv`, nincs útvonal)

```json
{ "mcpServers": { "blender": { "command": "uvx", "args": ["mcp-for-blender"] } } }
```

Ehhez a [uv](https://docs.astral.sh/uv/) kell (a `uvx` parancs a PATH-on legyen). Minden operációs rendszeren és bármelyik indítási mappából működik.

## Blender oldal

A Blenderben a repó gyökerében lévő `blender_mcp_addon.zip` addont kell telepíteni és bekapcsolni, és az addon paneljén elindítani a kapcsolatot, mielőtt a Claude Code csatlakozna.

## Ellenőrzés

Claude Code-ban a `/mcp` parancs mutatja, hogy a `blender` szerver csatlakozott-e. Ha `CONNECTION_CLOSED` vagy hasonló hibát látsz, ellenőrizd:
1. a repó gyökeréből indítottad-e a Claude Code-ot;
2. létezik-e a `.venv/Scripts/mcp-for-blender.exe` fájl (vagy elérhető-e a `uvx`);
3. fut-e a Blender, és be van-e kapcsolva az addon.
