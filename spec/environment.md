# Környezet és pálya

## Pályaelrendezés

Egy terület három képernyő széles és két képernyő magas: a kezdő képernyőtől egy képernyőnyi terület van balra és jobbra, valamint egy további képernyősor lefelé. A hajó a felső sor középső képernyőjén, a vízfelszínen lebeg. A terület bejárása folyamatos: amikor a macska a látható képernyő széléhez közelít, a kamera scrollozik a szomszédos területre. A képernyőváltás nem teleportálja a macskát és nem állítja meg a mozgását; a macska szabadon mozoghat a teljes látható képernyőterületen, a pálya külső határain belül. A lefelé vezető területsor mélyebb zónának számít.

A szemét és az ellenségek a teljes területen helyezkednek el. A mélyebb zónában arányaiban értékesebb szemét található; az ellenségek teljes számát és Y-koordinátától függő eloszlását az `enemy.md` írja le. Az egyes szeméttárgyak darabszámát a `szemet.md` határozza meg.

## 2D játéktér és ütközések

A játék 2D: minden játékobjektum ugyanazon a síkon helyezkedik el és az X/Y koordináták mentén mozog. A 3D modellek mélysége csak látványbeli; a Z tengelyen nincs mozgás vagy ütközésvizsgálat. Az ütközésvizsgálat kizárólag a játéktéri síkban, egyszerű kör- és ellipszishitboxokkal történik. Minden hitbox az objektum Phaser-objektumához tartozik, és a modell látványától függetlenül állítható. A hitbox a modellel együtt fordul a képernyőre merőleges tengely körül, így például a függőlegesen úszó macska ellipszise is függőleges.

Az `F2` billentyű kapcsolja a debug módot. Bekapcsolva a képernyőn a körök és ellipszisek körvonalai láthatók, kameragörgetés közben az objektumokkal együtt mozogva; a macska élete és oxigénje teljesen feltöltődik, majd egyik sem csökken. A debug mód fejlesztői szerveren (`npm run dev`) alapból bekapcsolt, a kiadott (GitHub Pages) buildben alapból kikapcsolt.

## Vizuális viselkedés

- A hajó finoman lebeg és ringatózik a hullámzó vízfelszínen.
- A vízfelület enyhén hullámzik; ez nem módosítja a macska irányítását. A vízfelszín a játéksík mögött a képernyőre merőleges irányban a távolba nyúlik, alulról látszik, és minél messzebb van, annál inkább beleolvad a víz színébe.
- Az óceánfenék a pálya alsó szélén látható, egyszerű dűnés felszínként a távolba nyúlik, és a távolabbi részei egyre kevésbé látszanak.
- A vízfelszín fölött ég látszik.
- Minél mélyebben jár a macska, annál sötétebb a víz, és annál rosszabb a látótávolság: a fény halványul, a távoli részek hamarabb eltűnnek, a képernyő szélei a macska körül besötétednek.
- Buborékok emelkednek az aljzattól a felszín felé több parallax rétegben. A mozgás a `study/cat-anim` tanulmányban használt megoldáshoz igazodhat.
- A mélységi zónák vizuális színnel vagy fénnyel jelezhetik, hogy a játékos mélyebbre jutott.

A modellek méretét a `study/all-assets` tanulmány méterben megadott célmérete határozza meg (például macska 1,1 m, cápa 2,6 m, hajó 4,16 m, szikla 1,21 m, korallzátony 2,2 m), egységes 120 játéktéri egység/méter szorzóval; így egymáshoz képesti méretarányuk megmarad. A tengerfenéki dekorációk ezen felül spawnoláskor véletlenszerűen 75–300%-os skálát kapnak (a kisebbek gyakoribbak; a játéksík előtti, takaró sorokban legfeljebb 180%, a sziklafal legfeljebb 150%; a leghátsó sorban a minimum is a duplája, 150%), valamint 0–360 fok közötti elfordulást a függőleges tengelyük körül. A dekorációk az aljukkal a tengerfenéken állnak, a távolabbi síkokban a dűnék magasságát követve. A többi modell mérete nem változik. A dekorációk a képernyő síkjára merőleges tengely körül nem foroghatnak. A játék síkjában nincs dekoráció: két sor a játéksík előtt (takaró sorok), három mögötte (takart sorok) helyezkedik el, egymástól egyenlő és képernyőn is jól elkülönülő Z-távolságra. A második és harmadik hátsó sor modelljei sötétebben jelennek meg, így a mélység jobban érzékelhető. A sorok sűrűn telepítettek: kavicsok, sziklák, korallzátonyok és (csak a hátsó sorokban) sziklafalak váltakoznak, súlyozott véletlennel. Egy soron belül az elemek nem fedhetik át egymást és nem kerülhetnek közel azonos pozícióra. Az elülső sorok elemei áttetszővé halványulnak, amikor a macska, egy ellenség vagy begyűjthető tárgy mögöttük van, így nem takarják el őket. A dekorációk az oxigénjelzőt sem takarhatják.

## Mélység és kockázat–jutalom

A felső zónában gyakoribbak az alacsony értékű tárgyak, míg az alsó zónában ritkább, magasabb értékű tárgyak találhatók. Az alsó zónában sűrűbb az ellenségjelenlét. Az oxigén minden zónában azonos sebességgel fogy, ezért a nagyobb mélységből a felszínre visszaérni több oxigént igényel. A játékosnak még a merülés előtt mérlegelnie kell, hogy a mélyebb zsákmány értéke megéri-e a hosszabb visszautat.

## Felfedezés visszajelzése

A képernyő szélén megjelenő irányjelző vagy minimap mutassa a hajó és a terület szélét. A mélységjelző mutassa, hogy a játékos a felső vagy alsó zónában jár. A hajóra sikeresen visszavitt tárgyak végleg eltűnnek.
