import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MouthRig } from './mouth';

/**
 * A claymation-style character built from primitives, plus the little set it
 * sits in (desk, chair, plant, wall). No external assets: every material is
 * either a flat standard material or a canvas-generated texture.
 */
export class ClayAvatar {
  readonly root = new THREE.Group();
  readonly set = new THREE.Group();
  private mouth: MouthRig;
  private head = new THREE.Group();
  private lids: THREE.Group[] = [];
  private chest = new THREE.Group();
  private t = 0;
  private blinkPhase = -1;
  private nextBlink = 2.2;

  constructor() {
    this.buildSet();
    this.buildBody();
    this.buildHead();
    this.chest.add(this.head);
    this.root.add(this.set, this.chest);
    this.mouth = new MouthRig(0.119);
    this.head.add(this.mouth.group);
  }

  // ------------------------------------------------------------- materials --
  private static mats = {
    skin: new THREE.MeshStandardMaterial({ color: 0x8f5a3f, roughness: 0.68, metalness: 0 }),
    lips: new THREE.MeshStandardMaterial({ color: 0x7d4038, roughness: 0.6 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x36241c, roughness: 0.66 }),
    sweater: new THREE.MeshStandardMaterial({
      color: 0xf2e9d9,
      roughness: 0.95,
      bumpMap: knitTexture(),
      bumpScale: 0.0018,
    }),
    glasses: new THREE.MeshStandardMaterial({ color: 0x4a3227, roughness: 0.45 }),
    lens: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.08,
      roughness: 0.1,
      metalness: 0,
    }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.85, roughness: 0.3 }),
    wood: new THREE.MeshStandardMaterial({ color: 0xd39a63, roughness: 0.6, map: woodTexture() }),
    chair: new THREE.MeshStandardMaterial({ color: 0xc3ab8e, roughness: 0.92 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xefe3d3, roughness: 1 }),
    pot: new THREE.MeshStandardMaterial({ color: 0xe7ddcc, roughness: 0.85 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x5d7a4a, roughness: 0.8 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x46603a, roughness: 0.85 }),
    eye: new THREE.MeshStandardMaterial({ color: 0xf6f2ec, roughness: 0.35 }),
    iris: new THREE.MeshStandardMaterial({ color: 0x4a2f21, roughness: 0.25 }),
    pupil: new THREE.MeshStandardMaterial({ color: 0x110b08, roughness: 0.2 }),
  };

  // ------------------------------------------------------------------- set --
  private buildSet(): void {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4), ClayAvatar.mats.wall);
    wall.position.set(0, 1.2, -1.5);
    wall.receiveShadow = true;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshStandardMaterial({ color: 0xe4d8c7, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    floor.receiveShadow = true;

    // Desk: the camera sits just below the character's eye line, so only the
    // near edge and the arms resting on it are in frame.
    const top = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.06, 1.3, 4, 0.02), ClayAvatar.mats.wood);
    top.position.set(0, 0.25, 0.44);
    top.receiveShadow = true;
    top.castShadow = true;

    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.24, 0.09, 3, 0.01), ClayAvatar.mats.wood);
    leg.position.set(-0.62, 0.11, 0.2);

    // Chair behind her.
    const back = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.5, 0.1, 5, 0.05), ClayAvatar.mats.chair);
    back.position.set(0, 0.55, -0.3);
    back.castShadow = true;
    back.receiveShadow = true;

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.09, 0.5, 5, 0.04), ClayAvatar.mats.chair);
    seat.position.set(0, 0.32, -0.12);

    this.set.add(wall, floor, top, leg, back, seat);
    this.set.add(this.buildPlant());
  }

  private buildPlant(): THREE.Group {
    const plant = new THREE.Group();
    plant.position.set(0.8, 0, -0.72);
    plant.scale.setScalar(0.85);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.26, 24), ClayAvatar.mats.pot);
    pot.position.y = 0.13;
    pot.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.014, 10, 28), ClayAvatar.mats.pot);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.255;
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.02, 20), ClayAvatar.mats.soil);
    soil.position.y = 0.245;

    const stems = new THREE.Group();
    const rng = mulberry32(7);
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + rng() * 0.5;
      const height = 0.55 + rng() * 0.35;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.01, height, 6),
        ClayAvatar.mats.leafDark,
      );
      stem.position.set(Math.cos(angle) * 0.06, 0.24 + height / 2, Math.sin(angle) * 0.06);
      stem.rotation.z = Math.cos(angle) * 0.12;
      stem.rotation.x = Math.sin(angle) * 0.12;
      stems.add(stem);

      for (let j = 0; j < 6; j += 1) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), j % 2 ? ClayAvatar.mats.leaf : ClayAvatar.mats.leafDark);
        const y = 0.32 + (j / 6) * height;
        const a = angle + j * 1.1;
        leaf.position.set(Math.cos(a) * 0.13, y, Math.sin(a) * 0.13);
        leaf.scale.set(0.42, 1.05, 0.16);
        leaf.rotation.set(Math.sin(a) * 0.9, a, Math.cos(a) * 0.9);
        stems.add(leaf);
      }
    }

    plant.add(pot, rim, soil, stems);
    return plant;
  }

  // ------------------------------------------------------------------ body --
  private buildBody(): void {
    const mats = ClayAvatar.mats;

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.05, 0.14, 20), mats.skin);
    neck.position.set(0, 0.885, 0);
    this.chest.add(neck);

    // Turtleneck: a lathe profile from the collar down to the waist.
    const profile = [
      new THREE.Vector2(0.088, 0.83),
      new THREE.Vector2(0.134, 0.803),
      new THREE.Vector2(0.176, 0.768),
      new THREE.Vector2(0.196, 0.712),
      new THREE.Vector2(0.204, 0.62),
      new THREE.Vector2(0.209, 0.52),
      new THREE.Vector2(0.213, 0.42),
      new THREE.Vector2(0.206, 0.33),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), mats.sweater);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.chest.add(torso);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.024, 14, 32), mats.sweater);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.826, 0);
    collar.castShadow = true;
    this.chest.add(collar);

    const lap = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.13, 0.32, 4, 0.06), mats.sweater);
    lap.position.set(0, 0.2, 0.02);
    lap.castShadow = true;
    lap.receiveShadow = true;
    this.chest.add(lap);

    // Arms: upper arm drops, forearm reaches forward onto the desk.
    for (const side of [-1, 1] as const) {
      const shoulder = new THREE.Vector3(side * 0.176, 0.75, 0.02);
      const elbow = new THREE.Vector3(side * 0.252, 0.42, 0.15);
      const wrist = new THREE.Vector3(side * 0.208, 0.33, 0.445);

      this.chest.add(limb(shoulder, elbow, 0.058, mats.sweater));
      this.chest.add(limb(elbow, wrist, 0.048, mats.sweater));
      const cuff = new THREE.Mesh(new THREE.SphereGeometry(0.047, 18, 14), mats.sweater);
      cuff.position.copy(wrist);
      this.chest.add(cuff);
      for (const [pos, radius] of [
        [shoulder, 0.056],
        [elbow, 0.055],
      ] as const) {
        const joint = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), mats.sweater);
        joint.position.copy(pos);
        joint.castShadow = true;
        this.chest.add(joint);
      }

      this.chest.add(hand(side, wrist, mats.skin));
    }
  }

  // ------------------------------------------------------------------ head --
  private buildHead(): void {
    const mats = ClayAvatar.mats;
    this.head.position.set(0, 0.985, 0);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.119, 48, 40), mats.skin);
    skull.scale.set(1, 1.07, 0.98);
    skull.castShadow = true;
    skull.receiveShadow = true;
    this.head.add(skull);

    // Ears + small gold hoops.
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 18, 14), mats.skin);
      ear.position.set(side * 0.108, -0.008, 0.008);
      ear.scale.set(0.55, 1, 0.8);
      this.head.add(ear);

      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.0032, 8, 18), mats.gold);
      hoop.position.set(side * 0.108, -0.042, 0.012);
      hoop.rotation.y = Math.PI / 2;
      this.head.add(hoop);
    }

    // Eyes. Everything sits on the ellipsoid surface: for x/y offsets the face
    // z is sz * sqrt(r² − (x/sx)² − (y/sy)²), with the skull scaled ~1 x 1.07 x 0.98.
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Group();
      eye.position.set(side * 0.042, 0.021, 0.1005);

      const white = new THREE.Mesh(new THREE.SphereGeometry(0.0188, 24, 18), mats.eye);
      white.scale.set(1, 1.05, 0.62);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0106, 20, 16), mats.iris);
      iris.scale.set(1, 1, 0.4);
      iris.position.z = 0.0092;

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 14, 12), mats.pupil);
      pupil.scale.set(1, 1, 0.4);
      pupil.position.z = 0.0136;

      const shine = new THREE.Mesh(
        new THREE.SphereGeometry(0.003, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.4 }),
      );
      shine.position.set(0.004, 0.005, 0.0155);

      eye.add(white, iris, pupil, shine);
      this.head.add(eye);

      // Eyelid: a dome that rotates down over the eye.
      const lidPivot = new THREE.Group();
      lidPivot.position.copy(eye.position);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0194, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), mats.skin);
      lidPivot.add(lid);
      lidPivot.rotation.x = -0.5;
      this.head.add(lidPivot);
      this.lids.push(lidPivot);

      // Brow, proud of the skin so it reads at a distance.
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0058, 0.026, 6, 12), mats.hair);
      brow.position.set(side * 0.043, 0.049, 0.1032);
      brow.rotation.z = Math.PI / 2 + side * 0.16;
      brow.rotation.x = -0.12;
      this.head.add(brow);
    }

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 18, 14), mats.skin);
    nose.position.set(0, -0.013, 0.1075);
    nose.scale.set(1, 0.82, 0.95);
    this.head.add(nose);

    this.head.add(this.buildGlasses());
    this.head.add(this.buildHair());
  }

  private buildGlasses(): THREE.Group {
    const mats = ClayAvatar.mats;
    const glasses = new THREE.Group();

    for (const side of [-1, 1] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0335, 0.0036, 12, 32), mats.glasses);
      ring.position.set(side * 0.043, 0.021, 0.1215);
      ring.rotation.y = side * -0.18;
      glasses.add(ring);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0315, 28), mats.lens);
      lens.position.set(side * 0.0435, 0.021, 0.1205);
      lens.rotation.y = side * -0.18;
      glasses.add(lens);

      const temple = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.115, 6), mats.glasses);
      temple.position.set(side * 0.0755, 0.023, 0.062);
      temple.rotation.set(Math.PI / 2.05, 0, side * 0.12);
      glasses.add(temple);
    }

    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.022, 6), mats.glasses);
    bridge.position.set(0, 0.029, 0.1225);
    bridge.rotation.z = Math.PI / 2;
    glasses.add(bridge);

    return glasses;
  }

  private buildHair(): THREE.Group {
    const mats = ClayAvatar.mats;
    const hair = new THREE.Group();
    const rng = mulberry32(3);
    const curlGeo = new THREE.SphereGeometry(1, 10, 8);

    // Curls over the crown and the back of the head, but not across the face.
    for (let i = 0; i < 2600 && hair.children.length < 230; i += 1) {
      const dir = new THREE.Vector3(rng() * 2 - 1, rng() * 1.3 - 0.25, rng() * 2 - 1).normalize();
      const isFace = dir.z > 0.22 && dir.y < 0.62;
      if (isFace) continue;
      if (dir.y < -0.3) continue;

      const r = 0.0135 + rng() * 0.0055;
      const curl = new THREE.Mesh(curlGeo, mats.hair);
      curl.position.copy(dir).multiplyScalar(0.1135);
      curl.scale.set(r, r * (1.1 + rng() * 0.4), r);
      curl.castShadow = true;
      hair.add(curl);
    }

    // Braided bun on top, tilted back like the reference.
    const bun = new THREE.Group();
    bun.position.set(0, 0.112, -0.048);
    bun.rotation.x = -0.3;

    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.022, 12, 28), mats.hair);
    coil.rotation.x = Math.PI / 2.15;
    bun.add(coil);

    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0195, 12, 10), mats.hair);
      bead.position.set(Math.cos(a) * 0.042, Math.sin(i * 1.7) * 0.008, Math.sin(a) * 0.042);
      bead.scale.set(1, 0.85, 1);
      bun.add(bead);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), mats.hair);
    knot.position.set(0, 0.014, 0);
    bun.add(knot);
    hair.add(bun);

    // Loose curls at the temples.
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 4; i += 1) {
        const curl = new THREE.Mesh(curlGeo, mats.hair);
        curl.position.set(side * (0.098 + i * 0.003), 0.005 - i * 0.022, 0.062 + i * 0.004);
        const r = 0.014 - i * 0.0015;
        curl.scale.set(r, r * 1.25, r);
        hair.add(curl);
      }
    }

    return hair;
  }

  // ----------------------------------------------------------------- frame --
  frameCamera(camera: THREE.PerspectiveCamera, controls: { target: THREE.Vector3 }): void {
    camera.fov = 34;
    camera.position.set(-0.06, 1.26, 2.46);
    camera.updateProjectionMatrix();
    controls.target.set(-0.04, 0.56, 0.05);
  }

  // ---------------------------------------------------------------- animate --
  /** Last weights handed to the mouth rig (also read by the smoke test). */
  lastVisemes: Record<string, number> = {};

  setVisemes(weights: Record<string, number>): void {
    this.lastVisemes = weights;
    this.mouth.apply(weights);
  }

  update(dt: number): void {
    this.t += dt;

    const breathe = Math.sin(this.t * 1.1) * 0.004;
    this.chest.position.y = breathe;
    this.chest.scale.set(1 + breathe * 0.05, 1, 1 + breathe * 0.05);

    this.head.rotation.y = Math.sin(this.t * 0.42) * 0.06;
    this.head.rotation.x = 0.045 + Math.sin(this.t * 0.63) * 0.02 - breathe * 0.4;
    this.head.rotation.z = Math.sin(this.t * 0.31) * 0.012;

    this.blink(dt);
  }

  private blink(dt: number): void {
    if (this.blinkPhase < 0) {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) this.blinkPhase = 0;
      return;
    }
    this.blinkPhase += dt;
    const half = 0.07;
    const closed = this.blinkPhase < half ? this.blinkPhase / half : Math.max(0, 1 - (this.blinkPhase - half) / (half * 1.3));
    for (const lid of this.lids) lid.rotation.x = -0.55 + closed * 1.75;
    if (this.blinkPhase > half * 2.3) {
      this.blinkPhase = -1;
      this.nextBlink = 2 + Math.random() * 3.5;
      for (const lid of this.lids) lid.rotation.x = -0.55;
    }
  }
}

// ------------------------------------------------------------------ helpers --
function limb(from: THREE.Vector3, to: THREE.Vector3, radius: number, material: THREE.Material): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(to, from);
  const length = dir.length();
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(0.01, length - radius), 6, 14), material);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

function hand(side: number, wrist: THREE.Vector3, material: THREE.Material): THREE.Group {
  // Palm flat on the desk, fingers pointing forward. The palm centre sits
  // half a palm-height above the desktop so nothing floats or clips.
  const handGroup = new THREE.Group();
  handGroup.position.copy(wrist).add(new THREE.Vector3(side * 0.01, -0.03, 0.06));
  handGroup.rotation.y = side * -0.14;

  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.034, 0.1, 3, 0.015), material);
  palm.castShadow = true;
  palm.receiveShadow = true;
  handGroup.add(palm);

  for (let i = 0; i < 4; i += 1) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.048, 4, 10), material);
    finger.position.set(-0.028 + i * 0.019, -0.004, 0.062 + (i === 1 || i === 2 ? 0.005 : 0));
    finger.rotation.x = Math.PI / 2;
    finger.rotation.z = (i - 1.5) * 0.05;
    finger.castShadow = true;
    handGroup.add(finger);
  }

  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0118, 0.032, 4, 10), material);
  thumb.position.set(side * -0.046, -0.002, 0.012);
  thumb.rotation.set(Math.PI / 2, 0, side * -0.85);
  thumb.castShadow = true;
  handGroup.add(thumb);

  return handGroup;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function knitTexture(): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Vertical ribs with a soft sheen, plus noise for the yarn.
  for (let x = 0; x < size; x += 8) {
    const g = ctx.createLinearGradient(x, 0, x + 8, 0);
    g.addColorStop(0, '#6a6a6a');
    g.addColorStop(0.45, '#a8a8a8');
    g.addColorStop(1, '#6a6a6a');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 8, size);
  }
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 5000; i += 1) {
    ctx.fillStyle = Math.random() > 0.5 ? '#ffffff' : '#000000';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  return texture;
}

function woodTexture(): THREE.Texture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c99a6b';
  ctx.fillRect(0, 0, w, h);

  const rng = mulberry32(11);
  for (let i = 0; i < 90; i += 1) {
    const y = rng() * h;
    ctx.strokeStyle = `rgba(${120 + rng() * 50}, ${80 + rng() * 40}, ${45 + rng() * 30}, ${0.12 + rng() * 0.2})`;
    ctx.lineWidth = 0.6 + rng() * 2.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) {
      ctx.lineTo(x, y + Math.sin((x / w) * Math.PI * (1.5 + rng())) * 6);
    }
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1);
  return texture;
}
