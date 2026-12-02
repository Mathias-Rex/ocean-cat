# 26 – Játékbeli macska: egybefüggő test és a nyakhoz illesztett akváriumnyílás

## Cél

A játék macskája (Marmalade) kinézete maradjon ugyanaz, de két dolgot javítani kellett.

**1. Gombócos test.** A test eddig különálló gombócokból állt: törzs, far, váll, has, lábszárak, mancsok, ujjak, farok. Ezek most egyetlen, simán összeolvadó felületet alkotnak.

**2. Akvárium nyílása.** Az akvárium nyílása eddig lefelé nézett, és túl kicsi volt. A nyílásnak a nyak felé kell néznie, a peremének pedig a testre kell feküdnie, nem belevágnia.

## Ok

**Gombócok.** A `create_swimming_cat.py` minden testrészt külön UV-gömbből rakott össze. Az illesztéseknél éles redők és látható gömbhatárok keletkeztek.

**Nyílás.** Az üveggömb (r = 0,93) a fej köré illeszkedik, ezért hátul a vállba lóg. Bármilyen kör alakú nyílás belevág a testbe, akár lefelé, akár hátrafelé néz.

## Megoldás

### `assets/scripts/create_swimming_cat.py`

**Test.** A törzs, a far, a váll, a has, a lábak, a mancsok, az ujjak, a farok és a mellkasi pamacsok metaball-elemek. Ezekből egyetlen mesh lesz („Swimming cat body”).

- **Méretek:** az elemek mérete a korábbi gombócokét követi. Az átfedéseknél kicsit kisebbek, hogy a sziluett ne hízzon meg.
- **Színezés:** a krémszínű has és mellkas vertex color (`FurColor`).
- **Simítás és költségkeret:** Smooth módosító a simításhoz, Decimate 0,5 a háromszögkerethez.

**Fej.** A fej külön metaball-család („Round cat head”), így nem olvad össze az előrenyúló mellső lábakkal.

**Akvárium.** A `fit_globe_to_body()` így alakítja ki a nyílást:

- **Nyílás:** az üveggolyó azon lapjait törli, amelyek a testen belül vagy legfeljebb 3 cm-re tőle vannak. Ehhez BVH-alapú legközelebbi-pont tesztet használ.
- **Csak a nyakrész:** csak a legnagyobb összefüggő foltot törli, vagyis a nyak/váll nyílást. Így a gömbön átnyúló láb nem üt külön lyukat.
- **Perem:** a nyílás peremét kisimítja, és a gömbön tartja.
- **Gallér:** a türkiz gallér („Spherical aquarium lower rim”) ezt a peremet követi. Csőként fut a peremen, a bundán fekszik.
- **Víz:** a víz és a vízvonal testbe lógó részeit eltávolítja.

**Arc és díszítés.** Az arc, a fülek, a csíkok, a bajusz, a karmok, a talppárnák és a buborékok változatlanok.

### `study/cat-anim/build_rig.py`

- **Súlyozott test:** az egybefüggő „Swimming cat body” mesh távolságalapú súlyokat kap a csontokhoz (`add_smooth_weights`). A súly a csontszakasz és a pont távolságából számol, levonva a testrész becsült vastagságát; a súlyok lágyan esnek le.
- **Merev részek:** minden más objektum a régi, név szerinti merev kötést kapja. A fej a nevében lévő „head” miatt a Head csonthoz kerül.
- **Animáció:** a csontváz és a „Swim Loop” animáció változatlan.

## Újragenerálás

A repó gyökeréből:

```sh
blender --background --factory-startup --python assets/scripts/create_swimming_cat.py
blender --background assets/swimming-cat.blend --python study/cat-anim/build_rig.py
cp study/cat-anim/cat-swim-rigged.glb assets/cat-swim-rigged.glb   # ezt tölti be a játék
```

## Ellenőrzés

- `cd game && npm test && npm run build`
- `npm run dev` után indíts új játékot. A macska úszik, a lábak a csontokkal együtt mozognak, a gallér a nyakon ül.

## Buktatók

- **A gömb túl nagy.** Ha a nyílást megint egyszerű, kör alakú vágásra cserélnéd, a gallér újra a vállba vágna. A gömb mérete miatt csak a testhez illesztett nyílás működik.
- **Közös család.** Ha a fej visszakerül a test metaball-családjába, az előrenyúló mellső lábak megint összeolvadnak a pofával.
- **Átnevezés.** A `build_rig.py` név alapján dönt: a „Swimming cat body” kap súlyozást, minden más merev kötést. Átnevezéskor mindkét szkriptet frissíteni kell.
