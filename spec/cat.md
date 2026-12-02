# Macska, oxigén és sérülés

## Mozgás

A macska fel, le, balra és jobbra mozog a vízben a `controls.md` szerint. A pályán belül a mozgás szabad, de a macska nem hagyhatja el a terület határait. A hajóhoz felúszva a merülés lezárul.

A búvármacska oldalnézetben látszik, nem a kamera felé fordulva; a modell függőleges tengely körüli 90 fokos elfordítása adja az oldalprofilt. A macska – és minden úszó elem, például a cápa, a szigony és a lövedék – a képernyőre merőleges tengely (Z) körül fordul a haladási irányába, és a hossztengelye körül úgy fordul, hogy a hasa mindig a tengerfenék felé nézzen; sosem úszik a hátán. Irányváltáskor (jobbról balra vagy fordítva) az orr felfelé ível át, közben a test a hossztengelye körül átfordul. Mozgás nélkül a macska vízszintesbe áll az utolsó vízszintes irányának megfelelően.

A főmenüben választható 2D rajzolt macska ugyanazt a mozgást és hitboxot használja, mint a 3D karakterek. A kétdimenziós képe vízszintes irányváltáskor tükröződik; függőleges mozgáskor a haladási irányába fordul.

Az alap mozgási sebesség a kiinduló érték; a búváruszony 1,5-szeres sebességet ad. A sebességfejlesztés segít a mély zónák gyorsabb elérésében és a felszínre való visszatérésben.

## Élet és sérülés

- A macska 3 élettel kezdi az új játékot.
- A cápa harapása 1 életet vesz el.
- A tengeri sünnel való ütközés 0,5 életet vesz el.
- Úszás közben a macska a vízben marad: nem emelkedhet a felszín fölé, a háta legfeljebb a vízfelszínig ér.
- Az oxigén teljes elfogyásakor a macska automatikusan a vízfelszínre úszik, és félig kiemelkedve lebeg rajta; nem repül a víz fölött.
- Az oxigén elfogyása után minden 5 másodpercben 0,5 élet vész el. Az időzítés az oxigén elfogyásának pillanatában indul, tehát az első másodperc is beleszámít; az első fél élet 5 másodperc elteltével vész el. A sebzés ezt követően 5 másodpercenként ismétlődik, amíg a macska fel nem ér a vízfelszín fölé.
- Ha a sebzés az életet nullára csökkenti, az aktuális játékmenet véget ér.

Sérülés után rövid sérthetetlenségi idő védi a játékost az egymás utáni érintéskároktól. Ennek alatt a macska vizuálisan villog. Az időtartam kiinduló értéke 1 másodperc.

Az extra életek vásárlással szerezhetők, legfeljebb kettővel növelve az alap három életet. A vásárolt életek a sikeres visszatérés után megmaradnak, de a nullára csökkenő élet mindig véget vet az aktuális merülésnek.

## Oxigén

Az oxigén a vízbe ugráskor kezd fogyni. A hajóhoz visszatérve a palack 8 másodperc alatt töltődik fel 0%-ról 100%-ra. A töltés egyenletesen halad, és a hajó adásvételi menüjének megnyitásakor is folytatódik; a világ és az ellenségek ezalatt szünetelnek. A HUD kijelzi a töltés állapotát. A merülés alatt az oxigén százalékos mérője mindig látható. A mérő 25%-nál jól látható figyelmeztetést ad; 10%-nál a figyelmeztetés erősebbé válik, villogó jelzéssel és rövid hanggal, ha az SFX engedélyezve van. Amint az oxigén elfogy, elindul a felszínre emelkedés és az oxigénhiány miatti sebzés időzítése.

Az oxigénpalack fejlesztése növeli a maximális oxigénmennyiséget, így a játékos tovább maradhat a víz alatt és mélyebbről is biztonságosabban visszatérhet. Az oxigénfogyás sebessége fejlesztéssel nem változik.

## Visszajelzések

- Az oxigénszint mindig látható a HUD-on.
- Sérüléskor a képernyő rövid vizuális jelzést ad, és a macska megfelelő animációt játszik le.
- Ha a cápa észlelte a macskát, a fenyegetés iránya a képernyőn vagy minimapon látható.
