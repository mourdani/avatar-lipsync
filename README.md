# Talking avatar — clay edition

**Live: https://mourdani.github.io/avatar-lipsync/**

A stylized clay character in the browser whose mouth is driven by real audio
analysis — a file, a microphone, or any `MediaStream` (a TTS voice agent, a
WebRTC call). No GPU, no server, no API key: the MFCC classifier runs in an
AudioWorklet + WASM, and only five viseme weights (`aa ih ou ee oh`) reach the
face rig.

![the avatar](docs/screenshot.png)

```bash
npm install
npm run dev        # http://localhost:5173
```

Click **Sample voice**, or **Microphone** and talk. Drag any audio file onto the
window, or use **Your clip**.

## How it works

```
audio ──▶ AudioContext ──▶ WLipSyncAudioNode ──▶ driver.weights
          (file / mic /           (MFCC +            │
           TTS stream)            WASM, in an        ▼
                                  AudioWorklet)   mouth rig
                                                  lips + interior + jaw
                                                       │
                                                       ▼
                                                 the face you see
```

Three links, each independently checkable — this is what `scripts/smoke.mjs`
asserts against a real browser:

| Stage | Where | What it means |
|---|---|---|
| `driver.weights` | `window.__avatar.driver.weights` | MFCC vowel classification, loudness-normalised |
| rig input | `window.__avatar.avatar.lastVisemes` | what the driver handed the face |
| rig output | the rendered frame | lips part, interior grows, mouth widens |

## The avatar

Everything is procedural three.js geometry — no model files, no textures on
disk. `src/avatar/mouth.ts` is a small rig: an upper lip, a lower lip, a dark
interior and two corners, all scaled by the viseme weights.

| Viseme | Mouth |
|---|---|
| `aa` | widest opening, jaw drops most |
| `oh`, `ou` | open but rounded / pursed |
| `ee`, `ih` | narrow opening, corners pulled wide |

`?avatar=vrm` swaps in a real VRM file (`public/models/avatar.vrm`) using the
same driver — useful when you want your own rigged character instead of the
hand-built one. ES modules mean no query params get cached wrongly, just reload.

## Files

```
index.html                 UI shell (status, buttons, viseme meters)
src/main.ts                scene, lights, driver wiring, UI events
src/audio/driver.ts        wlipSync engine + file / mic / buffer sources
src/avatar/clay.ts         character + set (desk, chair, plant, wall)
src/avatar/mouth.ts        the mouth rig driven by viseme weights
src/avatar/vrm.ts          optional VRM avatar behind ?avatar=vrm
src/style.css              the whole visual design
public/audio/sample.mp3    15 s TTS sample
public/audio/vowel.mp3     sustained vowels (A / O / E) — good for eyeballing sync
scripts/smoke.mjs          headless Playwright check + screenshots into shots/
scripts/shot.mjs           one screenshot of any URL
scripts/probe.mjs          projects key points to screen space (framing checks)
```

## Using your own voice

The TTS files are placeholders. Any of these work unchanged:

```ts
await driver.playUrl('/audio/line.wav');    // file: audible + synced
await driver.playBuffer(decodedAudioBuffer); // already-decoded PCM
await driver.useMicrophone();                // mic, analysis only
```

For streaming TTS, the mouth anticipates each sound because the engine smooths
on the fly — no phoneme timings or TTS-provider visemes are needed, and it is
language-independent (French, Kabyle, English behave the same).

## Tuning

In `LipSyncDriver.create()`:

| Option | Effect |
|---|---|
| `gain` | overall mouth openness (1.15 here) |
| `smoothness` | articulation smoothing in seconds; lower = snappier |

In `src/avatar/mouth.ts`, `apply()` maps weights to geometry: raise `aa`'s
multiplier for a bigger jaw drop, change the `wide` line for a model with a
narrower mouth.

## Gotchas

- **Secure context required.** `localhost` or HTTPS — AudioWorklet does not run
  on `http://192.168.x.x` without a cert. `npm run dev` binds `0.0.0.0`, so to
  test on a phone serve over HTTPS or through a tunnel.
- **First `LipSyncDriver.create()` must follow a user gesture** (autoplay
  policy). This demo creates it inside the click handler.
- **`dist/` needs a static server** (`npm run preview`), not `file://` — ES
  modules and `fetch` are blocked there.
- **One source at a time.** `playUrl` / `playBuffer` / `useMicrophone` replace
  the current source; `driver.stop()` eases the mouth shut.
- **WebGL is required.** The desktop app preview webview has WebGL disabled; the
  page detects that and says so instead of rendering a blank canvas.

## Verifying it yourself

```bash
npm run typecheck        # tsc, strict
npm run build            # vite build → dist/
npm run preview &        # serves dist/ on :4173
npm run smoke            # headless Chromium: load → play → assert
```

`SMOKE TEST: PASS` means the audio graph reached the engine
(`maxVolume > 0.05`), the weights reached the rig (`maxRigAa > 0.45`), an
open-mouth frame was captured, and the sustained-vowel pass held the mouth open
(`03-vowel.png`). Under software rendering this runs at a few fps, so
`window.__avatar.freezeDriver(true)` holds a pose for the camera; the console
hook exists for exactly that.

## Deploying

It is a static site — `dist/` is all you need.

```bash
npm run build                                  # relative paths, works in any subdirectory
BASE_PATH=/avatar-lipsync/ npm run build       # GitHub Pages project site
```

Deploy target: GitHub Pages, branch `gh-pages` (HTTPS matters — the AudioWorklet
needs a secure context, so a plain-HTTP host would break lip sync). `scripts/deploy-pages.sh`
does the whole thing: create repo → push `main` → build → force-push `dist` to
`gh-pages` → enable Pages.

The published build drops `public/models/` (the 10.7 MB VRM sample), so
`?avatar=vrm` only works when you run the project locally.

## Credits and licences

- [three.js](https://threejs.org) — MIT
- [wlipsync](https://github.com/nkalvi/wlipsync) / uLipSync — MIT (engine + profile,
  consumed through `three-vrm-lip-sync`, MIT)
- [@pixiv/three-vrm](https://github.com/pixiv/three-vrm) — MIT, only for the
  optional `?avatar=vrm` path; its bundled sample model is a demo asset, swap it
  before shipping anything commercial.
- Sample audio: generated with Edge TTS; replace with your own.
