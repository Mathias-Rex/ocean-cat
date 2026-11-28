# Gazdaság és fejlesztések

## Pénz és beváltás

A fizetőeszköz a coin. A játékos a hajó adásvételi menüjében adhatja el a nála lévő zsákmányt; az eladáskor annak értéke hozzáadódik az egyenleghez. A merülés közben a HUD az eladható zsákmány várható értékét mutatja. Életvesztéskor az aktuális, még el nem adott zsákmány elvész.

## Bolt

A bolt a hajó adásvételi menüjéből érhető el. A menü megjelenése szünetelteti a játékmenetet, így a játékos veszély nélkül adhat el és vásárolhat. A fejlesztések a teljes játékfutam során megmaradnak és a vásárlások összeadódnak: az ismételhető fejlesztések minden újabb vásárlással tovább növelik az adott tulajdonságot. A vásárlás azonnal levonja a coin árát; elégtelen egyenleg esetén a vásárlás nem hajtható végre, és a hiányzó összeg látható.

| Vásárlás | Hatás | Ár | Korlát |
|---|---|---:|---|
| Extra élet | +1 élet | 125 coin | Legfeljebb 2 vásárolható |
| Búváruszony | 1,5× mozgási sebesség | 50 coin | Egyszer |
| Szigony | Lehetővé teszi a cápák ideiglenes elkábítását | 100 coin | Egyszer; lövés a `Space` gombbal |
| Teherbírás-fejlesztés | Megkétszerezi az aktuális maximális kapacitást | 100 coin | Legfeljebb 2 vásárlás |
| Oxigénpalack-fejlesztés | +25% maximális oxigénkapacitás | 75 coin | Legfeljebb 4 vásárlás |

Az oxigénpalack árát és a 25%-os növekedést kiinduló értéknek kell tekinteni; ezek játékegyensúlyozáskor módosíthatók. A teherbírás alapértéke 3 tárgy. A fejlesztés vásárlásonként megkétszerezi az aktuális kapacitást, és legfeljebb kétszer vásárolható meg: 3 → 6 → 12 tárgy.

## Fejlesztések szerepe

- **Búváruszony:** gyorsabb mozgással rövidebb idő alatt lehet elérni a mély zónát és visszatérni.
- **Oxigénpalack:** hosszabb merülést tesz lehetővé, nagyobb biztonsági tartalékot ad a mélyből való visszaúthoz.
- **Teherbírás:** több tárgy vihető egy merülésben, ezért a játékos ritkábban kényszerül megszakítani a gyűjtést.
- **Szigony:** egy cápával való találkozásnál menekülési lehetőséget ad, de nem szünteti meg tartósan a veszélyt.
- **Extra élet:** több hibát enged meg egy merülésben.

## Jutalmazás és cél

A begyűjtött szemét coin értéke és a terület megtisztítási előrehaladása külön jutalom: a tárgy a hajóra visszahozva számít eltávolítottnak, a coin pedig akkor jár érte, amikor a játékos eladja az adásvételi menüben. Így a játékosnak választania kell a gyors, biztonságos visszatérés és a további kockázatos gyűjtés között.
