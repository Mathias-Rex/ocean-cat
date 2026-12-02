# Játékmenet és célok

## Alapötlet

A játékos egy búvármacskát irányít, aki egy felszíni hajóról indul, és veszélyes óceáni területekről szemetet gyűjt. A merülés alatt a zsákmány a macskánál marad; csak a hajóhoz való visszatéréskor válik pénzzé. A mélyebb területeken értékesebb tárgyak találhatók, de ott több ellenség és hosszabb visszaút nehezíti a gyűjtést.

## Egyetlen játékmenet-ciklus

Az új játék egyetlen folyamatos játékmenetet indít. A hajóhoz való visszatérés nem kezd új pályát vagy külön játékkört: a játék ugyanazon a területen folytatódik. A hajónál megjelenő menü adásvételi pontként működik, ahol a játékos eladja a nála lévő zsákmányt és fejlesztéseket vásárolhat.

1. A macska a hajóról a vízbe ugrik. A víz alatt az oxigén folyamatosan fogy.
2. A játékos szemetet gyűjt, kerüli az ellenségeket, és eldönti, hogy tovább merül-e vagy visszatér a hajóhoz.
3. A hajóhoz érve megjelenik az adásvételi menü. A játékos eladhatja a zsákmányt és vásárolhat; az oxigén feltöltése ekkor indul el, és 8 másodpercig tart.
4. A menü bezárásakor a játék az előző állapotból folytatódik, amíg a játékos be nem fejezi a terület megtisztítását vagy el nem veszti az összes életét.

Amíg az adásvételi menü látható, a játékmenet szünetel: az oxigénfogyás, az ellenségek és a környezeti játékelemek megállnak. Az oxigénfeltöltés időzítője ezalatt halad. A játékos minden visszatérés után megtartja pénzét, életét és megvásárolt fejlesztéseit. Az életvesztés miatt elvesztett zsákmány nem jár pénzzel.

## Fő cél és előrehaladás

A fő cél a kijelölt óceáni területek megtisztítása. A terület induló szemétdarabjai egyedi gyűjtési állapottal rendelkeznek, és ezek darabszáma adja a tisztítási célt. Minden felszedett tárgy után azonos típusú bónusz szemét jelenik meg véletlen, érvényes pályapozíción; ezek a bónusz tárgyak felvehetők és eladhatók, de nem növelik a területtisztítás célját. A HUD az induló cél darabszámát, az abból eddig leadott darabokat és az aktuális merülés teljes zsákmányát mutatja. Ha az összes induló szemét a hajóra kerül, a terület megtisztult, és megnyílik a következő terület. Az ellenségek nem számítanak szemétnek.

A pénz a fejlesztések és az extra életek megvásárlására szolgál. A terület kitakarítása akkor is számít, ha a játékos nem gyűjtött össze minden elérhető pénzt.

## Nehézség

A nehézségi szint a teljes terület ellenségeinek számát határozza meg: easy módban 2 cápa és 5 tengeri sün, medium módban 4 cápa és 7 tengeri sün, hard módban 8 cápa és 10 tengeri sün van. Ezek az értékek a teljes területre vonatkoznak, nem képernyőnként. A cápák megjelenési helyének esélyét a pálya Y-koordinátája befolyásolja a `enemy.md` szerint.

A nehézség új játék indításakor választható, és a futam alatt a beállításokból módosítható; a módosítás az aktuális terület újraindításakor lép életbe. A nehézség nem változtatja meg a szemét pénzértékét vagy a macska alapvető képességeit.

## Sérülés és életvesztés

Ha a macska élete nullára csökken, a futam véget ér: az aktuális, még el nem adott zsákmány elvész, és megjelenik a game over-képernyő, amely mutatja a terület tisztaságát és a megtartott coint. Innen új játék indítható vagy a főmenübe lehet lépni.

## Elfogadási feltételek

- A játékos egy folyamatos játékmenetben el tud indulni a hajóról, szemetet gyűjteni, majd visszatérni a hajóra.
- A játék minden játékeleme egy közös 2D síkban van; ütközésvizsgálat kizárólag ebben a síkban, kör- és ellipszishitboxokkal történik.
- Az `F2` be- és kikapcsolja az összes aktív hitbox debug-megjelenítését.
- A hajó adásvételi menüjének megjelenése szünetelteti a játékmenetet; bezárásakor ugyanaz a játékmenet folytatódik.
- A begyűjtött zsákmány a hajó adásvételi pontján adható el.
- Minden felszedett szemét után új, azonos típusú bónusz szemét jelenik meg; ez nem számít bele a területtisztítási célba.
- A mélyebbre merülés nagyobb értékű zsákmányhoz és több veszélyhez vezet.
- A terület szemétszámlálója a hajóra sikeresen visszahozott szemét után csökken.
- A terület teljes megtisztítása megnyitja a következő területet.
- Az összes élet elvesztésekor a futam véget ér, és a game over-képernyő jelenik meg; az el nem adott zsákmány elvész.

## Tengerfeneki dekoracio

A `seabed-stones.glb` kavicsok, a `seabed-rock.glb` szikla, a `coral-reef.glb` korallzaton es a `seabed-cliff.glb` sziklafal modell dekoraciokent jelenik meg, surun a teljes tengerfeneken. Minden uj jatek inditasakor veletlenszeru X-poziciot es meretezest kapnak a teljes palya tengerfeneken, a hajotol valo szabad tavolsaggal. A dekoraciok a jateksik elott ket, mogotte harom, egymastol egyenlo Z-tavolsagu sikban helyezkednek el; a jateksikban nincs dekoracio (reszletek: `environment.md`). A jatekmenet X/Y sikja es az utkozesvizsgalat ettol valtozatlan. A dekoracioknak nincs hitboxuk, nem akadalyok.
