import * as THREE from 'three';

/**
 * Mouth rig: two lips, a dark interior and a jaw hint. Driven by viseme
 * weights (0..1 each) exactly like a VRM's aa/ih/ou/ee/oh expressions.
 */
export class MouthRig {
  readonly group = new THREE.Group();
  private upper: THREE.Mesh;
  private lower: THREE.Mesh;
  private interior: THREE.Mesh;
  private cornerL: THREE.Mesh;
  private cornerR: THREE.Mesh;
  private baseY: number;

  constructor(private readonly radius: number) {
    const lipMat = new THREE.MeshStandardMaterial({
      color: 0x7d4038,
      roughness: 0.62,
      metalness: 0,
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0x3a1418,
      roughness: 0.85,
      metalness: 0,
    });

    const sphere = new THREE.SphereGeometry(1, 24, 16);

    this.interior = new THREE.Mesh(sphere, innerMat);
    this.interior.scale.set(0.026, 0.009, 0.011);
    this.interior.position.set(0, -0.004, -0.004);

    this.upper = new THREE.Mesh(sphere, lipMat);
    this.upper.scale.set(0.028, 0.0075, 0.012);
    this.upper.position.set(0, 0.004, 0.002);

    this.lower = new THREE.Mesh(sphere, lipMat);
    this.lower.scale.set(0.024, 0.009, 0.011);
    this.lower.position.set(0, -0.008, 0.001);

    this.cornerL = new THREE.Mesh(sphere, lipMat);
    this.cornerL.scale.set(0.008, 0.0065, 0.01);
    this.cornerL.position.set(-0.023, 0.0015, 0);

    this.cornerR = new THREE.Mesh(sphere, lipMat);
    this.cornerR.scale.set(0.008, 0.0065, 0.01);
    this.cornerR.position.set(0.023, 0.0015, 0);

    this.group.add(this.interior, this.upper, this.lower, this.cornerL, this.cornerR);

    // Sit the mouth on the face sphere, a little below the nose.
    const y = -0.048;
    const z = Math.sqrt(Math.max(0.0001, radius * radius - y * y)) - 0.003;
    this.group.position.set(0, y, z);
    this.group.rotation.x = 0.16;
    this.baseY = y;

    for (const mesh of this.group.children) mesh.castShadow = false;
  }

  apply(w: Record<string, number>): void {
    const aa = w.aa ?? 0;
    const oh = w.oh ?? 0;
    const ou = w.ou ?? 0;
    const ee = w.ee ?? 0;
    const ih = w.ih ?? 0;

    // Openness: 'aa' dominates, 'oh' and 'ou' round it out, front vowels barely.
    const open = Math.min(1, aa * 1.0 + oh * 0.62 + ou * 0.4 + ee * 0.22 + ih * 0.18);
    // Width: front vowels stretch the mouth, rounded ones purse it.
    const wide = 1 + ee * 0.26 + ih * 0.2 - ou * 0.22 - oh * 0.05;
    const purse = 1 + ou * 0.16 + oh * 0.06;

    this.interior.scale.set(0.026 * wide * purse, 0.004 + 0.02 * open, 0.011);
    this.interior.position.y = -0.002 - 0.008 * open;

    this.upper.position.y = 0.004 + 0.011 * open;
    this.upper.scale.x = 0.028 * wide;
    this.lower.position.y = -0.008 - 0.019 * open;
    this.lower.scale.x = 0.024 * wide;

    // Corners drift up on a smile, down on wide-open vowels.
    const cornerLift = 0.0015 - 0.002 * open;
    this.cornerL.position.set(-0.023 * wide, cornerLift, 0);
    this.cornerR.position.set(0.023 * wide, cornerLift, 0);

    this.group.position.y = this.baseY - 0.004 * open;
  }
}
