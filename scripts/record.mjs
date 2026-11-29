// Records a short clip of the demo for previews/docs (WebGL browsers only).
import { chromium } from 'playwright';
import { mkdir, rm } from 'node:fs/promises';

const APP_URL = process.env.URL ?? 'http://127.0.0.1:4173/';
const dir = new URL('../shots/video/', import.meta.url).pathname;
await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });

const browser = await chromium.launch({
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
const t0 = Date.now();
const context = await browser.newContext({
  viewport: { width: 960, height: 680 },
  recordVideo: { dir, size: { width: 960, height: 680 } },
});
const page = await context.newPage();
await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__avatar?.vrm && document.querySelector('#boot')?.classList.contains('is-hidden'), null, { timeout: 120_000 });
await page.waitForTimeout(1200);

// Recording starts with the context, so remember when playback starts:
// the loader takes a few seconds and the clip has to be trimmed to that offset.
const speakOffset = (Date.now() - t0) / 1000;
await page.click('#play');
await page.waitForTimeout(9000);
await page.click('#play'); // stop early
await page.waitForTimeout(600);

await context.close();
await browser.close();
console.log(JSON.stringify({ dir, speakOffset }));
