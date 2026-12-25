// Собирает 3D-модель из списка деталей
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PARTS } from '../content/index.js';
import { BUILD, makeCtx, buildScrews, V } from '../model/shapes.js';
import { byId } from './core.js';
import { scene } from './scene.js';

function compact(group) {
  // объединяем неподвижные сетки с общим материалом
  const by = new Map();
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const walk = (o, skip) => {
    for (const ch of [...o.children]) {
      if (ch.userData.keep) continue;
      walk(ch);
      if (ch.isMesh) {
        const k = ch.material;
        if (!by.has(k)) by.set(k, []);
        by.get(k).push(ch);
      }
    }
  };
  walk(group);
  for (const [mat, list] of by) {
    if (list.length < 2) continue;
    const gs = list.map((o) => {
      let g = o.geometry.clone();
      if (g.index) g = g.toNonIndexed();
      for (const n of Object.keys(g.attributes))
        if (n !== 'position' && n !== 'normal' && !(n === 'uv' && (mat.map || mat.alphaMap))) g.deleteAttribute(n);
      g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
      return g;
    });
    const g = mergeGeometries(gs);
    if (!g) continue;
    list.forEach((o) => o.removeFromParent());
    group.add(new THREE.Mesh(g, mat));
  }
}
// rig поворачивает устройство на столе, model держит на месте деталь, которую не двигают
export const rig = new THREE.Group(),
  model = new THREE.Group();
scene.add(rig);
rig.add(model);
for (const p of PARTS) {
  p.group = new THREE.Group();
  p.group.name = p.id;
  (p.host ? byId[p.host].group : model).add(p.group);
  p.group.userData.keep = true;
  const c = makeCtx(p);
  p.fast ? buildScrews(c, p) : BUILD[p.id](c, p);
  for (const s of p.stages)
    if (s.tip) {
      s.tip.userData.keep = true;
      s.tip.removeFromParent();
      p.group.add(s.tip);
      s.tip.position.copy(s.tipAt(() => 0).p);
      if (s.tip.isGroup) compact(s.tip);
    }
  p.spin?.forEach((w) => compact(w.g));
  if (p.twin) compact(p.twin);
  if (p.rotor) {
    compact(p.rotor);
    p.rotor.userData.keep = true;
  }
  compact(p.group);
  p.base = new THREE.Vector3();
  p.vis = 1;
  p.on = true;
  p.glow = 0;
  p.op = 1;
}
PARTS.forEach((p) => {
  p.kids = PARTS.filter((q) => q.parent === p.id && !q.fast);
  p.meshes = [];
  const w = (o) => {
    for (const ch of o.children) {
      if (PARTS.some((q) => q !== p && q.group === ch)) continue;
      if (ch.isMesh) {
        ch.userData.part = p;
        ch.userData.mat = ch.material;
        p.meshes.push(ch);
      }
      w(ch);
    }
  };
  w(p.group);
});
// габариты в собранном положении
for (const p of PARTS) {
  const b = new THREE.Box3();
  for (const m of p.meshes) {
    if (m.userData.flex) continue;
    m.updateWorldMatrix(true, false);
    m.geometry.computeBoundingBox();
    b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
  }
  if (b.isEmpty()) for (const s of p.stages) b.union(new THREE.Box3().setFromBufferAttribute(s.mesh.geometry.getAttribute('position')));
  p.box = b;
  p.big = b.getSize(new THREE.Vector3()).length() > 14;
  p.anchorV = p.anchor ? V(p.anchor) : b.getCenter(new THREE.Vector3());
}
