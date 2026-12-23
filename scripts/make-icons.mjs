// Draws the home screen icons in public/icons from app/icon.svg.
// Run with `node scripts/make-icons.mjs` after changing the icon.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const root = new URL("..", import.meta.url);
const svg = await readFile(new URL("app/icon.svg", root), "utf8");

// The card fan without its rounded background.
const fan = svg.match(/<g[\s\S]*<\/g>/)[0];

// Android crops a maskable icon to its own shape, keeping at least the
// middle 80% circle. Full bleed, with the fan shrunk to sit inside that circle.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
  <rect width="300" height="300" fill="#0a0a0a"/>
  <g transform="translate(150 150) scale(0.88) translate(-150 -150)">${fan}</g>
</svg>`;

const icons = [
  { file: "icon-192.png", size: 192, svg },
  { file: "icon-512.png", size: 512, svg },
  { file: "maskable-192.png", size: 192, svg: maskable },
  { file: "maskable-512.png", size: 512, svg: maskable },
];

const out = new URL("public/icons/", root);
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
try {
  for (const icon of icons) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
    const sized = icon.svg.replace("<svg ", `<svg width="${icon.size}" height="${icon.size}" `);
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${sized}`);
    await writeFile(new URL(icon.file, out), await page.screenshot({ omitBackground: true }));
    await page.close();
    console.log(`public/icons/${icon.file}`);
  }
} finally {
  await browser.close();
}
