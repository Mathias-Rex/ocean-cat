# Környezet és pálya

## Pályaelrendezés

Egy terület három képernyő széles és két képernyő magas: a kezdő képernyőtől egy képernyőnyi terület van balra és jobbra, valamint egy további képernyősor lefelé. A hajó a felső sor középső képernyőjén, a vízfelszínen lebeg. A terület bejárása folyamatos: amikor a macska a látható képernyő széléhez közelít, a kamera scrollozik a szomszédos területre. A képernyőváltás nem teleportálja a macskát és nem állítja meg a mozgását; a macska szabadon mozoghat a teljes látható képernyőterületen, a pálya külső határain belül. A lefelé vezető területsor mélyebb zónának számít.

A szemét és az ellenségek a teljes területen helyezkednek el. A mélyebb zónában arányaiban értékesebb szemét található; az ellenségek teljes számát és Y-koordinátától függő eloszlását az `enemy.md` írja le. Az egyes szeméttárgyak darabszámát a `szemet.md` határozza meg.

## Vizuális viselkedés

- A hajó finoman lebeg a hullámzó vízfelszínen.
- A vízfelület enyhén hullámzik; ez nem módosítja a macska irányítását.
- Az óceánfenék a pálya alsó szélén látható.
- Buborékok emelkednek az aljzattól a felszín felé több parallax rétegben. A mozgás a `study/cat-anim` tanulmányban használt megoldáshoz igazodhat.
- A mélységi zónák vizuális színnel vagy fénnyel jelezhetik, hogy a játékos mélyebbre jutott.

A dekoráció nem takarhatja el a macskát, a begyűjthető tárgyakat, az ellenségeket vagy az oxigénjelzőt.

## Mélység és kockázat–jutalom

A felső zónában gyakoribbak az alacsony értékű tárgyak, míg az alsó zónában ritkább, magasabb értékű tárgyak találhatók. Az alsó zónában sűrűbb az ellenségjelenlét. Az oxigén minden zónában azonos sebességgel fogy, ezért a nagyobb mélységből a felszínre visszaérni több oxigént igényel. A játékosnak még a merülés előtt mérlegelnie kell, hogy a mélyebb zsákmány értéke megéri-e a hosszabb visszautat.

## Felfedezés visszajelzése

A képernyő szélén megjelenő irányjelző vagy minimap mutassa a hajó és a terület szélét. A mélységjelző mutassa, hogy a játékos a felső vagy alsó zónában jár. A hajóra sikeresen visszavitt tárgyak végleg eltűnnek. Ha a merülés életvesztéssel zárul, az aktuális merülés tárgyai visszakerülnek a területre, így a játékos később újra megpróbálhatja begyűjteni őket.
