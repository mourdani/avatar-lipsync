// Screenshot helper: node scripts/shot.mjs <out.png> [url]
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const out = process.argv[2] ?? 'shots/shot.png';
const APP_URL = process.argv[3] ?? 'http://127.0.0.1:5173/';
await mkdir(new URL('../shots/', import.meta.url).pathname, { recursive: true });

const browser = await chromium.launch({
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1100, height: 780 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__avatar && document.querySelector('#boot')?.classList.contains('is-hidden'), null, { timeout: 120_000 });
await page.waitForTimeout(1200);

const cdp = await page.context().newCDPSession(page);
const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
await writeFile(out, Buffer.from(data, 'base64'));
if (errors.length) console.log('ERRORS:', errors.slice(0, 5));
console.log('saved', out);
await browser.close();
