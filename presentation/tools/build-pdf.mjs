// Renders source/index.html to the final 16:9 PDF (960×540 pt pages) and PNG previews of every slide.
// Usage (from presentation/tools):  npm run pdf
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = pathToFileURL(resolve(ROOT, "source/index.html")).href;
const PDF = resolve(ROOT, "ocean-cat-prezentacio.pdf");
const PNG_DIR = resolve(ROOT, "slides-png");
mkdirSync(PNG_DIR, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(SRC, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);

const pdfBytes = await page.pdf({ width: "1280px", height: "720px", printBackground: true, preferCSSPageSize: true });
try {
  writeFileSync(PDF, pdfBytes);
  console.log("saved", PDF);
} catch (error) {
  // The PDF is probably open in a viewer (locked on Windows): save next to it instead.
  const fallback = PDF.replace(/\.pdf$/, "-uj.pdf");
  writeFileSync(fallback, pdfBytes);
  console.warn(`${PDF} is locked (${error.code}); saved ${fallback} instead`);
}

// Full-HD (1920×1080) PNG of every slide, for projectors/monitors without a PDF viewer.
const hd = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
await hd.goto(SRC, { waitUntil: "networkidle" });
const slides = await hd.locator("section.slide").all();
for (const [i, slide] of slides.entries()) {
  await slide.screenshot({ path: `${PNG_DIR}/dia-${String(i + 1).padStart(2, "0")}.png` });
}
console.log("saved", slides.length, "slide PNGs");
await browser.close();
