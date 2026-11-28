# Játékspecifikáció

Ez a `spec/` könyvtár a játék viselkedésének forrása. A megvalósítás előtt az érintett témák dokumentumait kell követni; ha változik egy döntés, itt kell először átvezetni.

## Dokumentumok

- [Játékmenet és célok](game.md)
- [Környezet és pálya](environment.md)
- [Macska, oxigén és sérülés](cat.md)
- [Szemét és begyűjtés](szemet.md)
- [Ellenségek](enemy.md)
- [Gazdaság és fejlesztések](economy.md)
- [Irányítás](controls.md)
- [Menü, szünet és hang](menu.md)
- [Oktatás](tutorial.md)

## Rövid koncepció

A játékos egy búvármacskát irányít, aki a hajóról indulva óceáni szemetet gyűjt. A mélyebb területek értékesebb zsákmányt és több veszélyt rejtenek, az oxigén pedig korlátozza a merülés hosszát. A játékosnak a zsákmányt a hajóra kell visszavinnie, ahol pénzt kap érte, oxigént tölt, fejlesztéseket vásárolhat, és folytathatja a takarítást. A fő cél az óceán megtisztítása.

A játékmenet 2D síkban zajlik. Minden világobjektum saját Phaser JavaScript objektummal rendelkezik; a Three.js modellek csak a megjelenítést adják. Ütközés kizárólag a közös síkban, kör- és ellipszishitboxokkal történik. Az `F2` billentyű kapcsolja a hitboxok debug-megjelenítését.

## Döntések állapota

A dokumentumokban leírt számok az első játszható változat kiinduló értékei. A még nem játékegyensúlyozott értékeket „kiinduló érték” jelöli; ezek később módosíthatók a specifikáció frissítésével.
