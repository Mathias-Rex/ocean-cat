# Ellenségek

## Cápa

A cápa a vízben járőrözik. Ha a macska az észlelési sugarába kerül, a cápa üldözni kezdi. Ha elég messze kerül a macskától, visszatér a járőrözéshez. A játékos előre észlelheti, ha egy cápa üldözni kezdte: a cápa irányát HUD-jelzés mutatja, és rövid hangjelzés szólal meg, ha az SFX engedélyezve van.

A cápa 310 játéktéri egységen belül kezdi az üldözést, és 450 egységnél távolabb visszatér a járőrözéshez (kiinduló értékek, a 120 egység/méteres modellmérethez igazítva). A kezdő képernyőn (a felső sor középső képernyője, ahol a hajó van) és egy 200 egységes biztonsági sávban körülötte semmilyen ellenség nem jelenik meg; a cápák és a tengeri sünök ezen kívül, a teljes pályán oszlanak el. Így a játékosnak a kezdéskor mindig van ideje tájékozódni.

Ha a cápa hozzáér a macskához, harapó animációt játszik le, és 1 életet vesz el. A sérülési szabályokat a `cat.md` írja le. A megvásárolt szigony a cápát ideiglenesen elriasztja vagy elkábítja; nem távolítja el végleg a pályáról. A játékos a macska fejének ±90 fokos célzási tartományában céloz, majd a `Space` gombbal lő.

## Tengeri sün

A tengeri sün az óceánfenéken vagy annak közvetlen közelében lassan mozog. Érintése 0,5 életet vesz el. A sün nem üldözi a macskát.

## Darabszám és mélység

A darabszámok a teljes területre vonatkoznak:

| Nehézség | Cápák | Tengeri sünök |
|---|---:|---:|
| Easy | 2 | 5 |
| Medium | 4 | 7 |
| Hard | 8 | 10 |

Az ellenségdarabszám a teljes pályára érvényes, a nehézségi táblázat szerinti fix összmennyiség. A cápák elhelyezésénél a függőleges Y-koordináta határozza meg a spawn esélyét: minél lejjebb van a pont a pályán, annál nagyobb az esélye a cápa megjelenésének, így a mély és felszíni zónák aránya a pálya Y-tartományához igazodik. A már meghatározott teljes cápa- és sünszám nem változik. A tengeri sünök az alsó zónához és az óceánfenékhez kötődnek. A nehézség növelése a teljes darabszámot növeli, nem egy ellenség sebességét vagy sebzését.

## Veszélyjelzés

A HUD jelzi az üldöző cápák irányát. A cápa észlelésekor hangjelzés ad korai figyelmeztetést, majd közelségnél a jelzés vizuálisan erősebbé válik. A jelzés hangereje az SFX hangerőbeállítását követi.
