// Hungarian user-facing text. Every string shown to the player lives here so wording can change
// without touching game logic. Functions build text that contains numbers or names.

export const hu = Object.freeze({
  brand: { name: "Óceánmacska", eyebrow: "ÓCEÁNMACSKA", titleTop: "Óceán", titleBottom: "macska" },

  loading: {
    initial: "A víz alatti világ betöltése",
    item: (key) => `Betöltés: ${key}`,
    failed: (key) => `Nem sikerült betölteni: ${key}`,
  },

  difficulty: { easy: "Könnyű", medium: "Közepes", hard: "Nehéz" },
  characters: {
    classic: "Marmalade (eredeti)",
    rusty: "Rusty akváriummacska",
    storybook: "Mesekönyvi macska",
    sprite2d: "Rajzolt macska (2D)",
  },

  controls: { arrows: "Nyilak", wasd: "WASD", arrowsKeys: "↑ ← ↓ →", wasdKeys: "W A S D" },

  menu: {
    eyebrow: "MERÜLJ LE · TAKARÍTSD KI",
    tagline: "Gyűjtsd össze a hulladékot, és térj vissza a hajóra, mielőtt elfogy az oxigén.",
    character: "Karakter",
    difficulty: "Nehézség",
    controls: "Irányítás",
    start: "Új játék →",
    guide: "Rövid útmutató",
    settings: "Beállítások",
    wiki: "Wiki",
    missingModels: (list) => `Nem betölthető modellek (helyettesítő doboz): ${list}`,
    hint: (holdSeconds, debugKey) =>
      `E · TARTSD ${holdSeconds} MÁSODPERCIG A SZEMÉT FELVÉTELÉHEZ · ${debugKey} DEBUG (HITBOX + ÖRÖK O2/HP)`,
  },

  settings: {
    eyebrow: "BEÁLLÍTÁSOK",
    title: "Hang és irányítás",
    music: (percent) => `Zene hangereje: ${percent}%`,
    sfxUnavailable: "Hangeffekt nincs betöltve",
    sfxNote: "Külön hangeffekt-fájlok nem állnak rendelkezésre. A fontos veszélyjelzések láthatók.",
    difficultyNote: "A nehézség módosítása a terület újraindításakor lép életbe.",
    back: "Vissza",
  },

  guide: {
    eyebrow: "RÖVID ÚTMUTATÓ",
    title: "Merülj és takaríts",
    steps: ({ holdSeconds, damageSeconds, damageLives, debugKey }) => [
      "Mozogj a nyilakkal vagy WASD-vel. A kamera görgeti a pályát.",
      `Állj a szemét mellé, és tartsd nyomva az E-t ${holdSeconds} másodpercig. Közben a macska nem mozog; elengedéskor a számlálás újraindul.`,
      `Figyeld az oxigént. Ha elfogy, a macska feljön a felszínre. A felszín eléréséig ${damageSeconds} másodpercenként ${damageLives} életet veszít.`,
      "A hajónál szünetel a játék. Add el a rakományt, vegyél fejlesztést, és töltsd fel az oxigént.",
      "A fel/le gombokkal célzod a szigonyt (±90°), a Space-szel lősz.",
      `Az ${debugKey} debug módban hitboxokat mutat, és örök oxigént/életerőt ad.`,
    ],
    note: ({ refillSeconds, capacity, capacityUpgrades }) =>
      `0–100% oxigénfeltöltés: ${refillSeconds} másodperc. Alapkapacitás: ${capacity} tárgy; a zsák ${capacityUpgrades}-szer duplázható.`,
    back: "Vissza",
  },

  hud: {
    cleanliness: "TERÜLET TISZTASÁGA",
    oxygen: "OXIGÉN",
    cargo: "ZSÁKMÁNY",
    lives: "ÉLETEK",
    pause: "Szünet",
    coins: (value) => `${value} coin`,
    cargoValue: (value) => `${value} coin érték`,
    alertCritical: "KRITIKUS · FEL A FELSZÍNRE",
    alertLow: "KEVÉS AZ OXIGÉN",
    alertShark: "CÁPA A KÖZELBEN",
    alertSafe: "BIZTONSÁGOS",
    move: "MOZGÁS",
    collect: "GYŰJTÉS",
    pauseKey: "SZÜNET",
    collecting: (name) => `Gyűjtés: ${name}`,
  },

  dock: {
    eyebrow: "SS NORTHSTAR · ADÁSVÉTELI PONT",
    title: "Visszatérés a hajóra",
    subtitle: "A játék szünetel, az oxigén feltöltődik.",
    tank: "PALACK",
    coins: "Coin",
    lives: "Élet",
    area: "Terület",
    areaClean: (percent) => `${percent}% tiszta`,
    cargo: "Zsákmány",
    cargoSummary: (count, value) => `${count} tárgy · ${value} coin`,
    cargoTitle: "RAKOMÁNY",
    noCargo: "Nincs eladható szemét",
    sell: (value) => `Eladás · +${value} coin`,
    upgrades: "FEJLESZTÉSEK",
    upgradesKept: "Vásárlás után megmaradnak",
    max: "MAX",
    price: (value) => `${value} coin`,
    missing: (value) => `Hiányzik ${value} coin`,
    footer: (seconds) => `Oxigénfeltöltés 0–100%: ${seconds} mp. A világ ezalatt megáll.`,
    continue: "Folytatás →",
    products: {
      extraLife: { title: "+1 élet", description: () => "Egy további sérülést bírsz ki" },
      fins: { title: "Búváruszony", description: (multiplier) => `${multiplier}× gyorsabb úszás` },
      harpoon: { title: "Szigony", description: () => "Ideiglenesen elkábítja a cápát" },
      capacity: { title: "Nagyobb zsák", description: (capacity) => `Kapacitás duplázása · most ${capacity}` },
      oxygen: { title: "Nagyobb palack", description: (percent) => `+${percent}% oxigénkapacitás` },
    },
  },

  pause: {
    eyebrow: "SZÜNET",
    title: "Megállt a merülés.",
    summary: (count, value) => `${count} tárgy van nálad · ${value} coin vár eladásra`,
    resume: "Folytatás",
    settings: "Beállítások",
    restart: "Terület újraindítása",
    quit: "Kilépés a főmenübe",
    confirmEyebrow: "KILÉPÉS",
    confirmTitle: "Biztosan kilépsz?",
    confirmText: (count, value) =>
      count > 0
        ? `A nálad lévő ${count} tárgy (${value} coin) elvész, mert még nem adtad el.`
        : "Az aktuális futam véget ér.",
    confirmQuit: "Kilépés",
    cancel: "Mégse",
  },

  end: {
    gameOverEyebrow: "A MERÜLÉS VÉGET ÉRT",
    gameOverTitle: "Meghaltál.",
    gameOverText: (percent) => `Az aktuális zsákmány elveszett. A terület ${percent}%-ban tiszta.`,
    coinsKept: "Megtartott coin",
    newGame: "Új játék",
    menu: "Főmenü",
    winEyebrow: "TERÜLET MEGTISZTÍTVA",
    winTitle: "Szép munka, kapitány!",
    winText: "Az óceán ezen része újra tiszta.",
    soldTrash: "Eladott hulladék",
    items: (count) => `${count} tárgy`,
  },

  toast: {
    debug: (enabled) => `Debug mód: ${enabled ? "be (örök O2/HP)" : "ki"}`,
    damage: (reason, amount) => `${reason}: -${amount} élet`,
    collected: (name) => `${name} begyűjtve`,
    sold: "A rakomány eladva.",
    controlsChanged: "Az irányítás azonnal frissült.",
  },

  damage: { shark: "Cápaharapás", urchin: "Tengeri sün", oxygen: "Oxigén nélkül" },

  items: {
    bag: { name: "Műanyag zacskó", short: "Zacskó" },
    bottle: { name: "Műanyag palack", short: "Palack" },
    can: { name: "Fém üdítős doboz", short: "Doboz" },
    net: { name: "Halászháló", short: "Háló" },
    phone: { name: "Mobiltelefon", short: "Telefon" },
    laptop: { name: "Laptop", short: "Laptop" },
    withContents: (name, count) => `${name} (+${count} tárgy benne)`,
  },

  areas: { "reef-01": "Kék lagúna" },
});
