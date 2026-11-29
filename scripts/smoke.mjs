// Headless smoke test for the clay avatar: load → play → prove the mouth moves.
//
// Three links are checked separately, because they can fail independently:
//   1. engine weights  (MFCC classifier output)
//   2. rig input       (weights handed to the mouth rig)
//   3. visual          (a captured frame frozen on an open mouth)
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const APP_URL = process.env.URL ?? 'http://127.0.0.1:4173/';
const OUT = new URL('../shots/', import.meta.url).pathname;
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
  ],
});
const page = await browser.newPage({ viewport: { width: 1100, height: 780 }, deviceScaleFactor: 1 });

const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));

const report = { url: APP_URL };
const t0 = Date.now();
await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(
  () => window.__avatar && document.querySelector('#boot')?.classList.contains('is-hidden'),
  null,
  { timeout: 120_000 },
);
report.loadMs = Date.now() - t0;
report.triangles = await page.evaluate(() => window.__avatar.renderer.info.render.triangles);

const cdp = await page.context().newCDPSession(page);
const shot = async (name) => {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  await writeFile(`${OUT}${name}`, Buffer.from(data, 'base64'));
};

await page.waitForTimeout(700);
await shot('01-idle.png');

const probe = () =>
  page.evaluate(() => {
    const { driver, avatar } = window.__avatar;
    return {
      weights: driver ? { ...driver.weights } : null,
      volume: driver?.volume ?? 0,
      rigAa: avatar.lastVisemes?.aa ?? 0,
      audioState: driver?.audioContext?.state ?? null,
    };
  });

await page.click('#play');

const samples = [];
let captured = false;
const deadline = Date.now() + 15_000;
outer: while (Date.now() < deadline) {
  const s = await probe();
  samples.push(s);
  if (!captured && s.rigAa > 0.45) {
    // Software rendering runs at a few fps: freeze the driver so the probed
    // mouth pose is what the screenshot actually shows.
    await page.evaluate(() => window.__avatar.freezeDriver(true));
    await page.waitForTimeout(250);
    await shot('02-speaking.png');
    await page.evaluate(() => window.__avatar.freezeDriver(false));
    captured = true;
    break outer;
  }
  await page.waitForTimeout(90);
}

const max = (fn) => Number(Math.max(...samples.map(fn)).toFixed(2));
report.lipSync = {
  audioContextState: samples.at(-1)?.audioState ?? null,
  samples: samples.length,
  framesWithAudio: samples.filter((s) => s.volume > 0.02).length,
  maxVolume: max((s) => s.volume),
  maxEngineWeight: Object.fromEntries(
    ['aa', 'ih', 'ou', 'ee', 'oh'].map((n) => [n, max((s) => s.weights?.[n] ?? 0)]),
  ),
  maxRigAa: max((s) => s.rigAa),
  capturedOpenMouth: captured,
};

// Sustained vowel pass: the mouth stays open long enough to photograph.
await page.setInputFiles('#file', new URL('../public/audio/vowel.mp3', import.meta.url).pathname);
let held = null;
const vowelDeadline = Date.now() + 15_000;
while (Date.now() < vowelDeadline) {
  const s = await probe();
  if (s.rigAa > 0.5) {
    held = s;
    await page.evaluate(() => window.__avatar.freezeDriver(true));
    await page.waitForTimeout(250);
    await shot('03-vowel.png');
    await page.evaluate(() => window.__avatar.freezeDriver(false));
    break;
  }
  await page.waitForTimeout(90);
}
report.vowelPass = { rigAa: Number((held?.rigAa ?? 0).toFixed(2)) };

report.consoleErrors = consoleErrors;
await browser.close();

const ok =
  report.lipSync.maxVolume > 0.05 &&
  report.lipSync.maxRigAa > 0.45 &&
  report.vowelPass.rigAa > 0.5 &&
  captured &&
  consoleErrors.length === 0;

console.log(JSON.stringify(report, null, 2));
console.log(ok ? 'SMOKE TEST: PASS' : 'SMOKE TEST: FAIL');
process.exit(ok ? 0 : 1);
