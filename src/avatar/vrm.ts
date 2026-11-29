import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm';

/** Optional second avatar: a plain VRM file, driven through its expressions. */
export class VrmAvatar {
  private constructor(
    readonly root: THREE.Group,
    readonly vrm: VRM,
  ) {}

  static async load(url: string, onProgress?: (ratio: number) => void): Promise<VrmAvatar> {
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    const gltf = await loader.loadAsync(url, (event) => {
      if (event.total) onProgress?.(event.loaded / event.total);
    });

    const vrm = gltf.userData.vrm as VRM | undefined;
    if (!vrm) throw new Error('no VRM found in glTF');

    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse((obj) => {
      obj.frustumCulled = false;
    });

    const root = new THREE.Group();
    root.add(vrm.scene);

    for (const [bone, roll] of [
      ['leftUpperArm', -1.15],
      ['rightUpperArm', 1.15],
    ] as const) {
      const arm = vrm.humanoid?.getNormalizedBoneNode(bone);
      if (arm) arm.rotation.z = roll;
    }

    return new VrmAvatar(root, vrm);
  }

  setVisemes(weights: Record<string, number>): void {
    const em = this.vrm.expressionManager;
    if (!em) return;
    for (const name of ['aa', 'ih', 'ou', 'ee', 'oh'] as const) {
      if (em.getExpression(name)) em.setValue(name, weights[name] ?? 0);
    }
  }

  update(dt: number): void {
    this.vrm.update(dt);
  }

  frameCamera(camera: THREE.PerspectiveCamera, controls: { target: THREE.Vector3 }): void {
    this.root.updateMatrixWorld(true);
    const headBone = this.vrm.humanoid?.getNormalizedBoneNode('head');
    const headPos = new THREE.Vector3(0, 1.45, 0);
    if (headBone) headBone.getWorldPosition(headPos);

    controls.target.copy(headPos).add(new THREE.Vector3(0, -0.08, 0));
    camera.position.set(headPos.x, headPos.y + 0.02, headPos.z + 1.32);
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
  }
}
