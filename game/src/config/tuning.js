export const VIEW = Object.freeze({ width: 1280, height: 720 });

export const WORLD = Object.freeze({
  columns: 3, rows: 2, screenWidth: VIEW.width, screenHeight: VIEW.height,
  surfaceY: 150, seabedY: VIEW.height * 2 - 58,
});

export const PLAYER = Object.freeze({
  startLives: 3, maxPurchasedLives: 2, baseCapacity: 3, speed: 220,
  finMultiplier: 1.5, pickupHoldMs: 2000,
  collision: { type: "ellipse", rx: 34, ry: 22, offsetX: 0, offsetY: 0 },
});

export const OXYGEN = Object.freeze({
  baseSeconds: 60, refillSeconds: 8, damageEveryMs: 5000, damageLives: 0.5,
  warnings: [25, 10], upgradePercent: 25, maxUpgrades: 4,
});

export const ENEMY = Object.freeze({
  shark: { detectionRadius: 220, loseRadius: 320, patrolSpeed: 72, chaseSpeed: 118, damageLives: 1, collision: { type: "ellipse", rx: 56, ry: 27 } },
  urchin: { speed: 34, damageLives: 0.5, collision: { type: "circle", radius: 18 } },
  spear: { speed: 560, cooldownMs: 1100, stunMs: 2100, range: 620, collision: { type: "ellipse", rx: 25, ry: 7 } },
});

export const SHOP = Object.freeze({
  extraLife: { price: 125, maxPurchases: 2 }, fins: { price: 50, maxPurchases: 1 },
  harpoon: { price: 100, maxPurchases: 1 }, capacity: { price: 100, maxPurchases: 2 },
  oxygen: { price: 75, maxPurchases: OXYGEN.maxUpgrades },
});

export const DIFFICULTIES = Object.freeze({
  easy: { label: "Konnyu", sharks: 2, urchins: 5 },
  medium: { label: "Kozepes", sharks: 4, urchins: 7 },
  hard: { label: "Nehez", sharks: 8, urchins: 10 },
});

export const ITEM_DEFINITIONS = Object.freeze([
  { id: "bag", name: "Muanyag zacskó", value: 5, visual: "box", box: [27, 36, 12], collision: { type: "ellipse", rx: 13, ry: 16 } },
  { id: "bottle", name: "Muanyag palack", value: 10, visual: "model", collision: { type: "ellipse", rx: 14, ry: 23 } },
  { id: "can", name: "Fem uditos doboz", value: 10, visual: "model", collision: { type: "ellipse", rx: 13, ry: 19 } },
  { id: "net", name: "Halaszháló", value: 15, visual: "model", collision: { type: "ellipse", rx: 33, ry: 25 } },
  { id: "phone", name: "Mobiltelefon", value: 30, visual: "box", box: [24, 40, 9], collision: { type: "ellipse", rx: 14, ry: 22 } },
  { id: "laptop", name: "Laptop", value: 35, visual: "model", collision: { type: "ellipse", rx: 28, ry: 20 } },
]);

// One playable area is configured until the specification provides a level count and contents.
export const INITIAL_AREA = Object.freeze({
  id: "reef-01", name: "Kek laguna",
  collectibles: [
    { itemId: "bag", x: 640, y: 310 }, { itemId: "bottle", x: 1730, y: 170 },
    { itemId: "can", x: 1160, y: 530 }, { itemId: "net", x: 2510, y: 1090 },
    { itemId: "phone", x: 3220, y: 940 }, { itemId: "laptop", x: 1840, y: 1160 },
  ],
});

export const DEBUG = Object.freeze({ hitboxesKey: "F2", enabledByDefault: true });

export const DECORATION = Object.freeze({
  rockCount: 8,
  reefCount: 6,
  backDepth: -2,
  frontDepth: 8,
  horizontalPadding: 90,
  minimumSpacing: 150,
  seabedOffsetY: 0,
  minScalePercent: 75,
  maxScalePercent: 150,
  scaleMultiplier: 10,
});
