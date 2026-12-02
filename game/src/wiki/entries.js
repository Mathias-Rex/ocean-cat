// Wiki entries: one per model used by the game. Sizes, trash values and the harpoon price come from the
// same tuning tables the game uses (config/tuning.js), so the wiki cannot drift from the gameplay.
// To add a model: add its URL to MODEL_URLS (assets.js), its size to MODEL_SPECS, then one entry here.

import { MODEL_URLS } from "../assets.js";
import { ITEM_DEFINITIONS, MODEL_SPECS, SHOP } from "../config/tuning.js";

const CATEGORIES = Object.freeze({
  vehicle: "Jármű",
  character: "Karakter",
  enemy: "Ellenség",
  trash: "Szemét",
  gear: "Felszerelés",
  decor: "Dekoráció",
});

// `model` is the MODEL_URLS / MODEL_SPECS key. `rotationX` mirrors the game's own re-orientation.
const DEFINITIONS = [
  { id: "ship", category: "vehicle", name: "SS Northstar", note: "A felszínen lebegő óceánjáró. Itt kezdődik a merülés; a hajónál lehet eladni a zsákmányt, oxigént tölteni és fejlesztést venni." },
  { id: "cat", category: "character", name: "Marmalade", note: "A főszereplő, akváriumsisakos cirmos macska. Rigelt modell, úszó (Swim Loop) animációval." },
  { id: "rustyCat", category: "character", name: "Rusty akváriummacska", note: "Választható búvármacska rozsdás akváriumsisakkal. Rigelt modell, úszó (Swim Loop) animációval." },
  { id: "storybookCat", category: "character", name: "Mesekönyvi macska", note: "Választható, mesekönyvi stílusú búvármacska. Rigelt modell, úszó (Swim Loop) animációval." },
  { id: "shark", category: "enemy", name: "Zátonycápa", note: "Őrjáratozó ellenség nyíló-csukódó állkapoccsal és ringó farokkal. A szigony elkábítja." },
  { id: "urchin", category: "enemy", name: "Tengeri sün", note: "A tengerfenéken ül, tüskéi hullámzanak. Ha nekiúszol, fél életet veszítesz." },
  { id: "bag", category: "trash", name: "Műanyag zacskó", note: "Gyűrött, sodródó zacskó mosolygós mintával.", item: "bag" },
  { id: "bottle", category: "trash", name: "Műanyag palack", note: "A víz tetején lebegő palack címkével és kupakkal.", item: "bottle" },
  { id: "can", category: "trash", name: "Meow Cola doboz", note: "Horpadt, karcos fém üdítősdoboz „Meow Cola” felirattal.", item: "can" },
  { id: "net", category: "trash", name: "Halászháló", note: "Gubancos háló bójákkal és hínárral; a benne akadt tárgyak értéke is hozzáadódik.", item: "net" },
  { id: "phone", category: "trash", name: "Mobiltelefon", note: "Pókhálósan repedt kijelzőjű, algás, kagylós telefon.", item: "phone", rotationX: -Math.PI / 2 },
  { id: "laptop", category: "trash", name: "Hulladék laptop", note: "Repedt kijelzős, rozsdás, kagylós laptop.", item: "laptop" },
  { id: "harpoon", category: "gear", name: "Szigonypuska", note: "Bolti felszerelés. Külön „Harpoon Spear” node-ja a kilőhető lövedék.", price: SHOP.harpoon.price },
  { id: "harpoonSpear", category: "gear", name: "Szigony lövedék", note: "A kilőhető nyíl szakállas heggyel és narancs tollakkal; hegye +X irányba néz." },
  { id: "seabedStones", category: "decor", name: "Kavicsok", note: "Kis kőcsoport a tengerfenéken." },
  { id: "seabedRock", category: "decor", name: "Szikla", note: "Algás kőtömb hínárral és tengeri rózsával." },
  { id: "seabedCliff", category: "decor", name: "Sziklafal", note: "Rétegzett, párkányos sziklatorony korallal és hínárral." },
  { id: "coralReef", category: "decor", name: "Korallzátony", note: "Zátonydomb szarvas-, agy-, legyező- és csőkorallal, tengeri rózsákkal." },
];

const trashValue = new Map(ITEM_DEFINITIONS.map((definition) => [definition.id, definition.value]));

export const WIKI_ENTRIES = Object.freeze(
  DEFINITIONS.map((definition) => {
    const spec = MODEL_SPECS[definition.id];
    return Object.freeze({
      ...definition,
      categoryLabel: CATEGORIES[definition.category],
      url: MODEL_URLS[definition.id],
      meters: spec.meters,
      anchor: spec.anchor ?? "center",
      value: definition.item ? trashValue.get(definition.item) : undefined,
    });
  }),
);

export const WIKI_CATEGORY_ORDER = Object.freeze(Object.keys(CATEGORIES).map((key) => ({ key, label: CATEGORIES[key] })));
