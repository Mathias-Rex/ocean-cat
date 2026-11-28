# Irányítás

## Billentyűzet

A játékos a menüben választhat az alábbi két mozgáskiosztás közül. Csak a kiválasztott kiosztás vezérli a mozgást; a választás a beállításokban később megváltoztatható.

| Művelet | Nyílbillentyűk | WASD |
|---|---|---|
| Mozgás | Fel / Le / Bal / Jobb | W / S / A / D |
| Szemét felvétele | E nyomva tartása 2 másodpercig; közben a macska nem mozog | E nyomva tartása 2 másodpercig; közben a macska nem mozog |
| Szigony célzása | Fel / Le | W / S |
| Szigony elsütése | Space | Space |
| Szünet / vissza | Escape | Escape |
| Debug hitboxok be/ki | F2 | F2 |

A szigony célzási vonala a macska fejéből indul. A fej a macska előreirányához képest 90 fokkal felfelé vagy lefelé fordítható; a fel/le, illetve W/S bemenet állítja a szögét. A `Space` elsüti a szigonyt a beállított irányba. A menük billentyűzettel és mutatóeszközzel is kezelhetők.

Az `F2` ki/be kapcsolja a debug nézetet, amely a pályán lévő kör- és ellipszishitboxokat rajzolja ki. A debug nézet nem módosítja az ütközéseket vagy a játékmenet sebességét.

## Hozzáférhetőség és visszajelzés

- A mozgás és a felvétel bemenete nem igényel gyors ismételt billentyűnyomást.
- A két másodperces felvételt töltésjelző mutatja. Az `E` elengedése lenullázza a töltést, új lenyomáskor a két másodperc újraindul.
- A fontos jelzések hang nélkül is láthatók, így az SFX kikapcsolása nem rejti el a veszélyt.
- A billentyűkiosztás minden játékfutamban megmarad.
