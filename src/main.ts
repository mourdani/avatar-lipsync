import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ClayAvatar } from './avatar/clay';
import { VrmAvatar } from './avatar/vrm';
import { LipSyncDriver } from './audio/driver';
import './style.css';

const SAMPLE_URL = './audio/sample.mp3';
const VOWEL_URL = './audio/vowel.mp3';
const VRM_URL = './models/avatar.vrm';
const VISEMES = ['aa', 'ih', 'ou', 'ee', 'oh'] as const;

const $ = <T extends HTMLElement>(sel: string): T => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`missing element ${sel}`);
  return el as T;
};

const stageEl = $('#stage');
const bootEl = $('#boot');
const bootTextEl = $('#boot-text');
const statusEl = $('#status');
const meterEl = $('#meter');
const fpsEl = $('#fps');
const playBtn = $<HTMLButtonElement>('#play');
const micBtn = $<HTMLButtonElement>('#mic');
const fileInput = $<HTMLInputElement>('#file');
const dropzoneEl = $('#dropzone');

const visemeEls = new Map<string, HTMLElement>();
for (const name of VISEMES) visemeEls.set(name, $(`i[data-viseme="${name}"]`));

function setStatus(text: string, state: 'idle' | 'live' | 'busy' | 'error' = 'idle'): void {
  statusEl.textContent = text;
  statusEl.dataset.state = state;
}

function showFatal(message: string): void {
  bootEl.classList.remove('is-hidden');
  bootEl.querySelector('.boot__spinner')?.remove();
  bootTextEl.textContent = message;
  setStatus('no WebGL', 'error');
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

type Avatar = {
  root: THREE.Object3D;
  setVisemes(weights: Record<string, number>): void;
  update(dt: number): void;
  frameCamera(camera: THREE.PerspectiveCamera, controls: { target: THREE.Vector3 }): void;
};

async function boot(): Promise<void> {
  // -------------------------------------------------------------- renderer --
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stageEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xefe3d3);

  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.05, 40);
  camera.position.set(0, 1.02, 1.85);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 0.6;
  controls.maxDistance = 4;
  controls.minPolarAngle = Math.PI * 0.18;
  controls.maxPolarAngle = Math.PI * 0.62;

  scene.add(new THREE.HemisphereLight(0xfffaf2, 0xd8c0a6, 1.75));

  const key = new THREE.DirectionalLight(0xfff2e0, 1.9);
  key.position.set(-1.5, 2.4, 1.8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 8;
  key.shadow.camera.left = -1.4;
  key.shadow.camera.right = 1.4;
  key.shadow.camera.top = 1.8;
  key.shadow.camera.bottom = -0.4;
  key.shadow.radius = 4;
  key.shadow.bias = -0.0006;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xdfe9ff, 0.55);
  fill.position.set(1.8, 1.4, 0.8);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffffff, 0.55);
  rim.position.set(0.6, 1.8, -2.2);
  scene.add(rim);

  const front = new THREE.DirectionalLight(0xfff6ec, 0.45);
  front.position.set(0.3, 1.0, 2.4);
  scene.add(front);

  // ---------------------------------------------------------------- avatar --
  const params = new URLSearchParams(window.location.search);
  const wantVrm = params.get('avatar') === 'vrm';
  const label = wantVrm ? 'VRM' : 'clay';

  let avatar: Avatar;
  if (wantVrm) {
    bootTextEl.textContent = 'Loading avatar… 0%';
    avatar = await VrmAvatar.load(VRM_URL, (ratio) => {
      bootTextEl.textContent = `Loading avatar… ${Math.round(ratio * 100)}%`;
    });
  } else {
    avatar = new ClayAvatar();
  }

  scene.add(avatar.root);
  avatar.frameCamera(camera, controls);
  controls.update();
  bootEl.classList.add('is-hidden');
  setStatus(`${label} · ready`, 'idle');
  playBtn.disabled = false;
  micBtn.disabled = false;

  // -------------------------------------------------------------- lip sync --
  let driver: LipSyncDriver | null = null;
  let frozen = false;
  let speaking = false;
  let listening = false;
  let busy = false;

  const idleStatus = (): void => {
    if (!listening) setStatus(`${label} · ready`, 'idle');
  };

  async function ensureDriver(): Promise<LipSyncDriver> {
    if (driver) {
      await driver.resume();
      return driver;
    }
    driver = await LipSyncDriver.create();
    return driver;
  }

  async function startSource(run: (d: LipSyncDriver) => Promise<void>, description: string): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      const d = await ensureDriver();
      if (listening) stopMic(false);
      speaking = true;
      setStatus(description, 'live');
      await run(d);
    } catch (error) {
      console.error(error);
      setStatus(`audio error: ${(error as Error).message}`, 'error');
    } finally {
      speaking = false;
      busy = false;
      idleStatus();
    }
  }

  const playSample = (): Promise<void> =>
    startSource(async (d) => {
      const source = await d.playUrl(SAMPLE_URL);
      await source.ended;
    }, 'speaking · sample');

  const playVowel = (): Promise<void> =>
    startSource(async (d) => {
      const source = await d.playUrl(VOWEL_URL);
      await source.ended;
    }, 'speaking · vowels');

  async function startMic(): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      const d = await ensureDriver();
      listening = true;
      setStatus('listening · microphone', 'live');
      micBtn.classList.add('is-active');
      await d.useMicrophone();
    } catch (error) {
      console.error(error);
      listening = false;
      micBtn.classList.remove('is-active');
      setStatus(`mic blocked: ${(error as Error).message}`, 'error');
    } finally {
      busy = false;
    }
  }

  function stopMic(updateStatus = true): void {
    driver?.stop();
    listening = false;
    micBtn.classList.remove('is-active');
    if (updateStatus && !speaking) setStatus(`${label} · ready`, 'idle');
  }

  async function playFile(file: File): Promise<void> {
    if (busy) return;
    setStatus('decoding clip…', 'busy');
    try {
      const d = await ensureDriver();
      if (listening) stopMic(false);
      const buffer = await d.decode(await file.arrayBuffer());
      speaking = true;
      setStatus(`speaking · ${file.name}`, 'live');
      const source = await d.playBuffer(buffer);
      await source.ended;
    } catch (error) {
      console.error(error);
      setStatus(`could not play clip: ${(error as Error).message}`, 'error');
    } finally {
      speaking = false;
      idleStatus();
    }
  }

  // -------------------------------------------------------------------- UI --
  playBtn.addEventListener('click', () => void playSample());
  micBtn.addEventListener('click', () => {
    if (listening) stopMic();
    else void startMic();
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) void playFile(file);
    fileInput.value = '';
  });
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && !event.repeat) {
      event.preventDefault();
      if (speaking) {
        driver?.stop();
        speaking = false;
        idleStatus();
      } else {
        void playSample();
      }
    }
  });

  let dragDepth = 0;
  window.addEventListener('dragenter', (event) => {
    event.preventDefault();
    dragDepth += 1;
    dropzoneEl.classList.add('is-visible');
  });
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('dragleave', (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropzoneEl.classList.remove('is-visible');
  });
  window.addEventListener('drop', (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropzoneEl.classList.remove('is-visible');
    const file = event.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('audio/')) void playFile(file);
    else if (file) setStatus('that is not an audio file', 'error');
  });

  // ---------------------------------------------------------------- render --
  const timer = new THREE.Timer();
  let fpsFrames = 0;
  let fpsWindow = 0;

  function animate(): void {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);

    fpsFrames += 1;
    fpsWindow += dt;
    if (fpsWindow >= 0.5) {
      fpsEl.textContent = `${Math.round(fpsFrames / fpsWindow)} fps`;
      fpsFrames = 0;
      fpsWindow = 0;
    }

    if (driver && !frozen) avatar.setVisemes(driver.weights);
    avatar.update(dt);

    if (driver) {
      for (const name of VISEMES) {
        const bar = visemeEls.get(name);
        if (bar) {
          const value = Math.max(0, Math.min(1, driver.weights[name] ?? 0));
          bar.style.transform = `scaleY(${0.06 + value * 0.94})`;
        }
      }
      const meter = meterEl.firstElementChild as HTMLElement | null;
      if (meter) meter.style.transform = `scaleX(${Math.max(0, Math.min(1, driver.volume))})`;
    }

    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  animate();

  Object.defineProperty(window, '__avatar', {
    get: () => ({
      avatar,
      driver,
      renderer,
      camera,
      controls,
      speaking,
      listening,
      playVowel,
      freezeDriver: (value: boolean) => {
        frozen = value;
      },
    }),
  });
}

if (hasWebGL()) {
  boot().catch((error) => {
    console.error(error);
    showFatal(`Could not start: ${(error as Error).message}`);
  });
} else {
  showFatal(
    'This webview has WebGL disabled, so the 3D avatar cannot render. Open http://localhost:5173 in Firefox or Chrome instead.',
  );
}
