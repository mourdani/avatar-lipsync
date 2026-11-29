
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const b = await chromium.launch({ args: ['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto('https://mourdani.github.io/avatar-lipsync/', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__avatar && document.querySelector('#boot')?.classList.contains('is-hidden'), null, { timeout: 90000 });
await p.waitForTimeout(1200);
const cdp = await p.context().newCDPSession(p);
const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
await writeFile('shots/mobile.png', Buffer.from(data, 'base64'));
const rect = await p.evaluate(() => { const r = document.querySelector('.panel').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight }; });
console.log(JSON.stringify({ rect, errs }));
await b.close();
