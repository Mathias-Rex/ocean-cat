# Menü, szünet és hang

## Főmenü

A játék betöltésekor a főmenü jelenik meg. A menü mögött a kezdő képernyő él: a hajó ringatózik, a hullámok mozognak, buborékok szállnak, és néhány cápa úszkál; a macska nincs ott. Ez csak háttér: új játék indításakor a teljes világ (díszlet, macska, szemét, ellenségek) az inicializálás során újonnan jön létre. A rövid útmutató széles, kéthasábos panel, amely görgetés nélkül elfér. Innen új játék indítható, kiválasztható a karakter, a nehézség és az elsődleges mozgáskiosztás, valamint megnyithatók a beállítások. A karakter Marmalade (az eredeti macska), a Rusty akváriummacska, a Mesekönyvi macska és a Rajzolt macska (2D) közül választható; a választás megmarad a következő munkamenetre. Új játék alaphelyzetbe állítja az aktuális futam területtisztítását, pénzét, életét és fejlesztéseit.

## Hajó adásvételi menü

Ez a menü a hajónál elérhető adásvételi pont: a játékos itt adhatja el a nála lévő zsákmányt, és itt vásárolhat fejlesztéseket. A menü akkor jelenik meg, amikor a macska a hajó hitboxához ér; a kezdéskor a hajó mellől induló macskánál csak azután, hogy egyszer eltávolodott a hajótól. Ez ugyanannak a folyamatos játékmenetnek a felülete, nem külön játékkör vagy új merülésindító képernyő.

Amíg a menü látható, az oxigénfogyás, az ellenségek és minden játékmeneti mozgás szünetel. A hajóhoz éréskor elindul az oxigén 8 másodperces feltöltése, amely a menü alatt is halad. A menüben látszik a coin egyenleg, az életek száma, a fejlesztések, a terület megtisztítási aránya, az eladható zsákmány értéke és az oxigén töltöttsége. A játékos a menü bezárásával ugyanott folytatja a játékmenetet.

Ha elfogy az összes élet, nem ez a menü, hanem a game over-képernyő jelenik meg, és a futam véget ér (lásd `game.md`).

## Szünet

Az `Escape` játék közben megnyitja a szünetmenüt, és megállítja a játékidőt, az ellenségeket és az oxigénfogyást. A szünetmenüben folytatás, beállítások megnyitása, a terület újraindítása (ekkor lép életbe a módosított nehézség) és főmenübe kilépés érhető el. A főmenübe kilépés megerősítést kér, mert az aktuális, még el nem adott zsákmány elveszik; a megerősítésnél a „Mégse” az alapértelmezett. Az `Escape` a szünetmenü alnézeteiből (beállítások, megerősítés) a szünet főnézetére lép vissza, onnan folytatja a játékot; a főmenüben az útmutatót és a beállításokat zárja be.

## Beállítások

- Elsődleges mozgáskiosztás: nyílbillentyűk vagy WASD.
- SFX hangerő: 0–100%, alapértelmezés 70%.
- Zene hangerő: 0–100%, alapértelmezés 50%.
- Külön némítási lehetőség az SFX és a zene számára.

A beállítások játék közben és menüből is megnyithatók. A módosítás azonnal érvényesül és megmarad a következő munkamenetre.

## Hang és jelzések

A játék zenét és különálló hangeffektusokat használ. A hangjelzések az üldöző cápa és az alacsony oxigén korai észlelését segítik. Minden hanggal közölt fontos információ vizuálisan is megjelenik a HUD-on. A böngésző hangját az első felhasználói interakció után lehet elindítani.
