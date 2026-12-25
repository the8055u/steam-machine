// Сцена three.js: рендер, свет, камера. Пола и теней нет, свет едет вместе с камерой
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { viewer } from './core.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
viewer.prepend(renderer.domElement);
export const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(28, 1, 1, 600);
scene.add(camera);
{
  // окружение с одинаковыми светлыми панелями со всех шести сторон
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial({ color: 0x767677, side: THREE.BackSide })));
  for (const [x, y, z] of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ])
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 3.2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.49, 1.47), side: THREE.DoubleSide }),
      );
      m.position.set(x * 9.5, y * 9.5, z * 9.5);
      m.lookAt(0, 0, 0);
      m.translateY(s * 3.6);
      env.add(m);
    }
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.03).texture;
  pm.dispose();
}
scene.add(new THREE.AmbientLight(0xffffff, 1.7));
for (const [x, y, z, i] of [
  [-9, 11, 5, 1.7],
  [11, 2, 4, 0.8],
  [0, -10, 4, 0.8],
]) {
  const l = new THREE.DirectionalLight(0xffffff, i);
  l.position.set(x, y, z);
  camera.add(l, l.target);
  l.target.position.set(0, 0, -10);
}
export const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.09;
controls.minDistance = 3;
controls.maxDistance = 420;
controls.zoomToCursor = true;
