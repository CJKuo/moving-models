// Loading a .glb, and the soft shadow under it.
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

// Returns { scene, mesh }: everything in the file, and its (last) mesh.
export async function loadModel(url, onProgress) {
  const { scene } = await new GLTFLoader().loadAsync(url, onProgress);
  let mesh; scene.traverse(o => { if (o.isMesh) mesh = o; });
  return { scene, mesh };
}

// Wraps a model so it is centered on its middle and `length` long on its longest side.
export function fitModel(scene, length = 1) {
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3());
  const k = length / Math.max(size.x, size.y, size.z), holder = new THREE.Group();
  scene.position.sub(box.getCenter(new THREE.Vector3())).multiplyScalar(k);
  scene.scale.multiplyScalar(k);
  return holder.add(scene);
}

// All corner points of a model, for makeShadow.
export function pointsOf(object) {
  const out = [], v = new THREE.Vector3();
  object.updateMatrixWorld(true);
  object.traverse(o => {
    const p = o.isMesh && o.geometry.attributes.position;
    for (let i = 0; p && i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); }
  });
  return new THREE.BufferAttribute(new Float32Array(out), 3);
}

// Soft top-down silhouette, used as the shadow on the tag.
function shadowTexture(pos) {
  const W = 128, H = 80, R = 3;
  let g = new Float32Array(W * H);
  for (let i = 0; i < pos.count; i++) {
    const x = Math.round((pos.getX(i) / 1.3 + 0.5) * W), y = Math.round((pos.getZ(i) / 0.8125 + 0.5) * H);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) g[(y + a) * W + x + b] = 1;
  }
  for (let pass = 0; pass < 3; pass++) for (const s of [1, W]) {
    const o = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let sum = 0;
      for (let k = -R; k <= R; k++) {
        const xx = s === 1 ? x + k : x, yy = s === 1 ? y : y + k;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H) sum += g[yy * W + xx];
      }
      o[y * W + x] = sum / (2 * R + 1);
    }
    g = o;
  }
  const px = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) px[i * 4 + 3] = 255 * g[i];
  const tex = new THREE.DataTexture(px, W, H);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// A flat shadow for the tag. `points` are in model space: X long, Z sideways, about 1 unit long.
export function makeShadow(points) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8125),
    new THREE.MeshBasicMaterial({ map: shadowTexture(points), color: 0x06202c, transparent: true, depthWrite: false }));
  mesh.renderOrder = 1;
  return mesh;
}
