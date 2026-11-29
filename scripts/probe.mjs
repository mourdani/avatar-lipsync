
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'] });
const p = await b.newPage({ viewport: { width: 1100, height: 780 } });
await p.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__avatar?.camera, null, { timeout: 60000 });
const res = await p.evaluate(() => {
  const { camera } = window.__avatar;
  const pts = {
    headTop: [0, 1.08, 0], chin: [0, 0.86, 0.06], handsL: [-0.21, 0.3, 0.5],
    handsR: [0.21, 0.3, 0.5], tableFront: [0, 0.28, 1.1], shoulders: [0, 0.75, 0],
  };
  const out = {};
  for (const [k, [x, y, z]] of Object.entries(pts)) {
    const v = new window.__avatar.avatar.root.constructor === Object ? null : null;
    const p = { x, y, z };
    const vec = { ...p };
    const proj = new DOMPoint();
    // three is bundled; use the camera's own matrices via a small helper
    const m = camera.projectionMatrix.elements, w = camera.matrixWorldInverse.elements;
    out[k] = { ndc: null };
    // project manually
    const vx = w[0]*x + w[4]*y + w[8]*z + w[12];
    const vy = w[1]*x + w[5]*y + w[9]*z + w[13];
    const vz = w[2]*x + w[6]*y + w[10]*z + w[14];
    const cx = m[0]*vx + m[4]*vy + m[8]*vz + m[12];
    const cy = m[1]*vx + m[5]*vy + m[9]*vz + m[13];
    const cw = m[3]*vx + m[7]*vy + m[11]*vz + m[15] || 1;
    out[k] = { x: Math.round(((cx/cw)+1)*550), y: Math.round((1-(cy/cw))*390) };
    void proj; void vec;
  }
  const r = document.querySelector('.panel').getBoundingClientRect();
  return { pts: out, panel: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
});
console.log(JSON.stringify(res, null, 1));
await b.close();
