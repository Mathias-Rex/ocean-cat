# Óceánmacska – prezentáció

A javított, 16:9-es (960×540 pt) bemutató és minden nyersanyaga. A szöveg és a színek az eredeti
PDF-ével azonosak, csak a hibák lettek javítva:

- a screenshotok 16:9-es keretben, teljes egészükben látszanak (korábban oldalt/alul le voltak vágva);
- a 7. dián a lábléc és a képaláírás, a 8. dián a lábléc és a megjegyzés már nem csúszik egymásra;
- a 8. dián a Code Trio logó nincs levágva;
- új screenshotok készültek a játékról és a study appokról 1920×1080-ban (a modellekre ráközelítve).

## Tartalom

| Útvonal | Mi ez |
| --- | --- |
| `ocean-cat-prezentacio.pdf` | A javított prezentáció (8 dia, 16:9). |
| `slides-png/dia-01.png … dia-08.png` | Minden dia Full HD (1920×1080) PNG-ként. |
| `source/index.html`, `source/style.css` | A diák forrása (HTML/CSS, Segoe UI + Georgia). |
| `source/assets/code-trio-logo.jpg` | A Code Trio logó (az eredeti PDF-ből kinyerve). |
| `source/screenshots/*.png` | A diákon használt screenshotok (1920×1080). |
| `source/screenshots/*-overview.png` | Ugyanazok a study oldalak ráközelítés nélkül. |
| `source/screenshots/*-series/` | Sorozatfelvételek, ezekből lett kiválasztva a legjobb kocka (főmenü cápákkal, Meow Cola felirat szemből, szigonypuska oldalnézetből, játékmenet). |
| `eredeti/` | Az eredeti (hibás) PDF, oldalanként PNG-ben, és a belőle kinyert képek. |
| `tools/` | Szkriptek a screenshotok és a PDF újragenerálásához. |

## Újragenerálás

```sh
# 1. A játék és a study appok elindítása (a repó gyökeréből)
sh presentation/tools/start-servers.sh

# 2. Screenshotok (Chrome kell hozzá); opcionálisan csak egy: npm run screenshots -- trash-can
cd presentation/tools
npm install
npm run screenshots

# 3. A sorozatokból kiválasztott kockák bemásolása, pl.:
#    cp ../source/screenshots/game-menu-series/frame-10.png ../source/screenshots/game-menu.png

# 4. PDF + dia-PNG-k
npm run pdf
```

A dev szerveren a játék debug módban indul (hitboxok); a szkript F2-vel kikapcsolja a felvétel előtt.
