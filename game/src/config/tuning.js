// Gameplay and presentation tuning. Values marked as starting values in spec/ live here so
// balancing changes touch one file. Distances are game-plane pixels unless noted.

export const VIEW = Object.freeze({ width: 1280, height: 720 });

export const WORLD = Object.freeze({
  columns: 3,
  rows: 2,
  width: VIEW.width * 3,
  height: VIEW.height * 2,
  surfaceY: 150,
  seabedY: VIEW.height * 2 - 58,
  edgePadding: 60,
});

// Shared model scale: model sizes come from the all-assets study in meters (spec/environment.md).
export const PIXELS_PER_METER = 120;

// Target size of each model's bounding box. `forward` names the model axis its nose points along;
// every model is re-oriented so it faces +X with its up side on +Y before gameplay rotation.
export const MODEL_SPECS = Object.freeze({
  ship: { meters: 4.16, axis: "x", anchor: "bottom" },
  cat: { meters: 1.1, axis: "longest", forward: "z", skinned: true, animation: true },
  rustyCat: { meters: 1.1, axis: "longest", forward: "z", skinned: true, animation: true },
  storybookCat: { meters: 1.1, axis: "longest", forward: "z", skinned: true, animation: true },
  shark: { meters: 2.6, axis: "longest", skinned: true, animation: true },
  urchin: { meters: 0.275, axis: "longest", animation: true },
  bag: { meters: 0.165, axis: "longest" },
  bottle: { meters: 0.275, axis: "longest" },
  can: { meters: 0.165, axis: "longest" },
  net: { meters: 0.726, axis: "longest" },
  // The phone lies flat in its export; stand it up so its screen faces the camera.
  phone: { meters: 0.165, axis: "longest", rotationX: -Math.PI / 2 },
  laptop: { meters: 0.363, axis: "longest" },
  harpoon: { meters: 0.363, axis: "longest" },
  harpoonSpear: { meters: 0.341, axis: "longest" },
  // Decorations stand on the seabed: the bottom of their bounds is the pivot.
  seabedRock: { meters: 1.21, axis: "longest", anchor: "bottom" },
  coralReef: { meters: 2.2, axis: "longest", anchor: "bottom" },
  seabedStones: { meters: 0.495, axis: "longest", anchor: "bottom" },
  seabedCliff: { meters: 2.2, axis: "longest", anchor: "bottom" },
});

export const PLAYER_CHARACTERS = Object.freeze({
  classic: Object.freeze({ modelKey: "cat" }),
  rusty: Object.freeze({ modelKey: "rustyCat" }),
  storybook: Object.freeze({ modelKey: "storybookCat" }),
  sprite2d: Object.freeze({ type: "sprite", textureKey: "spriteCat" }),
});
export const DEFAULT_PLAYER_CHARACTER = "classic";

// Swimmers turn toward their heading around the screen normal and roll around their long axis to keep the belly down.
export const SWIM = Object.freeze({ turnRate: 9, rollRate: 12, levelRate: 4 });

export const PLAYER = Object.freeze({
  startLives: 3,
  baseCapacity: 3,
  speed: 300,
  finMultiplier: 1.5,
  surfaceSpeed: 300,
  autoSurfaceSpeed: 175,
  pickupHoldMs: 2000,
  pickupRadius: 95,
  invulnerableMs: 1000,
  // The cat starts next to the boat, on the middle screen of the top row (spec/environment.md).
  start: { offsetFromBoatX: 60, yBelowSurface: 150 },
  // Out of oxygen the cat floats at the surface: its centre this many px above the surface line (half out).
  surfaceClearance: 6,
  // While swimming the cat stays in the water: its centre at least this many px below the surface line,
  // so its back is just under the surface (the hitbox ry is 26).
  swimTopBelowSurface: 18,
  bottomClearance: 15,
  harpoonOffset: 40,
  spearSpawnOffset: 62,
  // Harpoon aim: up/down turns the aim by this rate within ±maxAimRadians of the facing (spec/controls.md).
  aimRate: Math.PI * 0.9,
  maxAimRadians: Math.PI / 2,
  aimLineLength: 170,
  // Hurt feedback: emissive flash on the cat plus a red screen flash (spec/cat.md).
  hurtFlashMs: 450,
  collision: { type: "ellipse", rx: 46, ry: 26, offsetX: 0, offsetY: 0 },
});

export const OXYGEN = Object.freeze({
  baseSeconds: 60,
  refillSeconds: 8,
  damageEveryMs: 5000,
  damageLives: 0.5,
  warningPercent: 25,
  criticalPercent: 10,
  upgradePercent: 25,
  maxUpgrades: 4,
});

export const ENEMY = Object.freeze({
  shark: {
    detectionRadius: 310,
    loseRadius: 450,
    patrolSpeed: 100,
    chaseSpeed: 165,
    damageLives: 1,
    verticalMargin: 60,
    collision: { type: "ellipse", rx: 115, ry: 30 },
    // Bite: the jaw/tail clip plays faster, the shark lunges, then backs off before chasing again.
    bite: { durationMs: 450, animationSpeed: 3.5, lungeSpeed: 260, retreatMs: 900 },
  },
  urchin: { speed: 48, damageLives: 0.5, seabedOffset: 8, collision: { type: "ellipse", rx: 16, ry: 9 } },
  // Enemies never spawn on the starting screen or within this many px of it (spec/enemy.md).
  spawnSafeMargin: 200,
  spear: { speed: 780, cooldownMs: 1100, stunMs: 2100, range: 870, collision: { type: "ellipse", rx: 20, ry: 4 } },
});

export const BOAT = Object.freeze({
  // Middle screen of the top row (spec/environment.md).
  x: VIEW.width * 1.5,
  draft: 42,
  bob: { amplitude: 6, speed: 1.1, rollAmplitude: 0.03, rollSpeed: 0.8 },
  // Touching this hitbox docks the cat; it is the single source of truth for docking.
  collision: { type: "ellipse", rx: 260, ry: 80, offsetX: 0, offsetY: -60 },
});

export const SHOP = Object.freeze({
  extraLife: { price: 125, maxPurchases: 2 },
  fins: { price: 50, maxPurchases: 1 },
  harpoon: { price: 100, maxPurchases: 1 },
  capacity: { price: 100, maxPurchases: 2 },
  oxygen: { price: 75, maxPurchases: OXYGEN.maxUpgrades },
});

export const DIFFICULTIES = Object.freeze({
  easy: { sharks: 2, urchins: 5 },
  medium: { sharks: 4, urchins: 7 },
  hard: { sharks: 8, urchins: 10 },
});

// Display names live in src/i18n (TEXT.items[id]).
export const ITEM_DEFINITIONS = Object.freeze([
  { id: "bag", value: 5, collision: { type: "ellipse", rx: 10, ry: 11 } },
  { id: "bottle", value: 10, collision: { type: "ellipse", rx: 17, ry: 6 } },
  { id: "can", value: 10, collision: { type: "ellipse", rx: 6, ry: 10 } },
  { id: "net", value: 15, collision: { type: "ellipse", rx: 44, ry: 34 } },
  { id: "phone", value: 30, collision: { type: "ellipse", rx: 8, ry: 11 } },
  { id: "laptop", value: 35, collision: { type: "ellipse", rx: 22, ry: 16 } },
]);

// One playable area is configured until the specification provides a level count and contents.
// A net may hold other trash (`contents`): their value is added to the net and they take no capacity (spec/szemet.md).
export const INITIAL_AREA = Object.freeze({
  id: "reef-01",
  collectibles: [
    { itemId: "bag", x: 640, y: 310 },
    { itemId: "bottle", x: 2700, y: 175 },
    { itemId: "can", x: 1160, y: 530 },
    { itemId: "net", x: 2510, y: 1090, contents: ["bottle", "can"] },
    { itemId: "phone", x: 3220, y: 940 },
    { itemId: "laptop", x: 1840, y: 1160 },
  ],
});

// Live backdrop behind the main menu: the starting screen with the boat, no cat, a few patrolling sharks.
export const MENU_OCEAN = Object.freeze({
  sharkCount: 3,
  sharkMinY: 330,
  sharkMaxY: 640,
  // Sharks turn around this far outside the visible screen, so they keep crossing the view.
  sharkTurnMargin: 260,
  // Depth used for water colour and light while the menu is open (0 = surface, 1 = seabed).
  depth: 0.12,
});

export const BUBBLES = Object.freeze({ count: 24, minRadius: 2, maxRadius: 7, minSpeed: 12, maxSpeed: 32, sway: 8 });

// Debug mode (F2): hitbox outlines plus infinite oxygen/lives. Enabled by default on the dev server.
export const DEBUG = Object.freeze({
  toggleKey: "F2",
  showHitboxesByDefault: import.meta.env.DEV,
  godModeByDefault: import.meta.env.DEV,
});

// Seabed decorations sit in planes parallel to the play plane, never in it: `frontLayers` planes in front
// of it (they cover) and `backLayers` planes behind it, `layerSpacing` apart along Z.
export const DECORATION = Object.freeze({
  // Weighted pick per item. `backOnly` kinds (tall cliffs) never stand in the covering front planes.
  kinds: [
    { kind: "seabedStones", weight: 4 },
    { kind: "seabedRock", weight: 3 },
    { kind: "coralReef", weight: 2 },
    // The cliff is already a 2.2 m tower; at 300% it would outgrow the whole water column.
    { kind: "seabedCliff", weight: 1, backOnly: true, maxScalePercent: 150 },
  ],
  frontLayers: 2,
  backLayers: 3,
  // Per-plane minimum scale overrides, keyed by plane level (-3 = third plane behind the play plane).
  // The extra far-back plane holds only big pieces: twice the normal minimum.
  layerMinScalePercent: { "-3": 150 },
  // Per-plane colour multiplier (1 = unchanged): the second and third planes behind render darker.
  layerShade: { "-2": 0.78, "-3": 0.6 },
  // Wide enough that each plane reads as its own row on screen (perspective shifts rows up/down).
  layerSpacing: 170,
  horizontalPadding: 90,
  // No decorations within this distance of the boat's x (spec: free space around the boat).
  boatClearance: 320,
  // Items are packed left to right; the free gap between neighbours is random in [rowGap, maxRowGap] px.
  rowGap: 4,
  maxRowGap: 30,
  // Share of a decoration's size that neighbours in the same row must keep clear. Below 1 lets the edges
  // of neighbours touch or tuck in (natural clusters) while their centres stay well apart.
  footprintFactor: 0.75,
  // Sink the base slightly into the sand so no gap shows on dune slopes (px, positive = down).
  seabedOffsetY: 8,
  minScalePercent: 75,
  maxScalePercent: 300,
  // Front planes are magnified by perspective and cover the play plane, so their pieces stay smaller.
  frontMaxScalePercent: 180,
  // Scale = min + (max - min) * random^scaleBias: >1 favours smaller pieces, so big ones stay occasional.
  scaleBias: 2,
  // Covering decorations fade so they never hide the cat, enemies or trash (spec/environment.md).
  coverOpacity: 0.3,
  coverFadeRate: 4,
});

// Underwater look: the play plane sits at z = 0; seabed and surface recede along -Z and fade into the water.
export const ENVIRONMENT = Object.freeze({
  cameraDistance: 1400,
  backExtent: 3200,
  seabedFrontExtent: 560,
  skyDistance: 3300,
  shallowWater: 0x1a87a6,
  deepWater: 0x031b29,
  surfaceColor: 0x7fdbe6,
  skyTop: 0x8fd3ea,
  skyHorizon: 0xd9f5f6,
  sandNear: 0xa48a62,
  sandFar: 0x6d6150,
  // Fog distance beyond the play plane where far seabed/surface fully disappears (shallow → deep).
  fogFarShallow: 2600,
  fogFarDeep: 1100,
  lightDimming: 0.6,
  shadeMaxOpacity: 0.85,
  waveAmplitude: 5,
  seabedRoughness: 34,
});
