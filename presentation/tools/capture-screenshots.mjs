// Captures every screenshot used by the presentation at 1920×1080 (16:9).
// Prerequisite: the game and the study apps are running (see start-servers.sh).
// Usage (from presentation/tools):  npm install  &&  npm run screenshots
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../source/screenshots");
mkdirSync(OUT, { recursive: true });

const VIEWPORT = { width: 1920, height: 1080 };
const wait = (page, ms) => page.waitForTimeout(ms);

/**
 * Study pages. `zoom` is a mouse-wheel deltaY applied over the 3D view (negative = closer),
 * `at` is where the wheel is scrolled (the 3D viewport center of that page layout).
 */
const ONLY = process.argv[2]; // optional: capture only the shot whose name contains this text
const STUDIES_ALL = [
  { name: "study-all-assets", port: 5101, zoom: -750, at: [960, 470] },
  { name: "study-cat-anim", port: 5102, zoom: -250, at: [960, 500] },
  { name: "study-gray-reef-shark", port: 5103, zoom: -150, at: [960, 500] },
  { name: "study-sea-urchin", port: 5104, zoom: -350, at: [800, 560] },
  // The can spins on the turntable: a series is recorded so the frame where the "Meow Cola"
  // label faces the camera can be picked (copied to study-trash-can.png).
  { name: "study-trash-can", port: 5105, zoom: -100, at: [800, 560], series: 30 },
  { name: "study-coral-reef", port: 5106, zoom: -250, at: [800, 560] },
  { name: "study-harpoon", port: 5107, zoom: -180, at: [800, 560], series: 30 },
];
const STUDIES = STUDIES_ALL.filter((s) => !ONLY || s.name.includes(ONLY));

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
});

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("saved", name);
}

for (const s of STUDIES) {
  const page = await browser.newPage({ viewport: VIEWPORT });
  await page.goto(`http://127.0.0.1:${s.port}/`, { waitUntil: "networkidle" });
  await wait(page, 6000);
  await shot(page, `${s.name}-overview`);
  if (s.zoom) {
    await page.mouse.move(...s.at);
    for (let i = 0; i < 5; i++) {
      await page.mouse.wheel(0, s.zoom / 5);
      await wait(page, 120);
    }
    await page.mouse.move(1910, 1070); // park the cursor outside the 3D view
    await wait(page, 2500);
    await shot(page, s.name);
  }
  if (s.series) {
    mkdirSync(`${OUT}/${s.name}-series`, { recursive: true });
    for (let i = 0; i < s.series; i++) {
      await page.screenshot({ path: `${OUT}/${s.name}-series/frame-${String(i).padStart(2, "0")}.png` });
      await wait(page, 400);
    }
    console.log("saved", `${s.name}-series`);
  }
  await page.close();
}

// ---- Game ----
if (ONLY && !"game".includes(ONLY)) {
  await browser.close();
  process.exit(0);
}
const page = await browser.newPage({ viewport: VIEWPORT });
await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await wait(page, 5000);
// The menu sharks swim across the screen: record a series and pick the frame where a shark is
// clearly visible and not hidden behind the menu card (chosen frame is copied to game-menu.png).
mkdirSync(`${OUT}/game-menu-series`, { recursive: true });
for (let i = 0; i < 26; i++) {
  await page.screenshot({ path: `${OUT}/game-menu-series/frame-${String(i).padStart(2, "0")}.png` });
  await wait(page, 1500);
}
console.log("saved game-menu-series");

await page.getByRole("button", { name: /Új játék/ }).first().click();
await wait(page, 2500);
const skip = page.locator('[data-action="skip-tutorial"]');
if (await skip.count()) {
  await skip.first().click();
  await wait(page, 1500);
}
// The dev server starts in debug mode (hitbox outlines); F2 turns it off. Wait for the toast to fade.
await page.keyboard.press("F2");
await wait(page, 4500);
await shot(page, "game-start");

// Swim a route and record a series; the best frame is copied to game-play.png.
mkdirSync(`${OUT}/game-play-series`, { recursive: true });
let frame = 0;
async function swim(keys, ms) {
  for (const k of keys) await page.keyboard.down(k);
  const until = Date.now() + ms;
  while (Date.now() < until) {
    await wait(page, 450);
    await page.screenshot({ path: `${OUT}/game-play-series/frame-${String(frame++).padStart(2, "0")}.png` });
  }
  for (const k of keys) await page.keyboard.up(k);
}
await swim(["ArrowDown"], 1800);
await swim(["ArrowRight"], 2000);
await swim(["ArrowDown", "ArrowRight"], 2500);
await swim(["ArrowRight"], 2500);
await swim([], 1500);
console.log("saved game-play-series");
await page.keyboard.press("Escape");
await wait(page, 1200);
await shot(page, "game-pause");

await browser.close();
