// Камера: что показать на каждом шаге и как туда приехать
import * as THREE from 'three';
import { PARTS, STEPS } from '../content/index.js';
import { V } from '../model/shapes.js';
import { makeDesk } from '../model/desk.js';
import { $, clamp01, ease, viewer, calm, phone, byId, live } from './core.js';
import { scene, camera, controls } from './scene.js';
import { rig, model } from './assembly.js';
import {
  axisOf,
  reach,
  matOf,
  state,
  cur,
  orderIdx,
  doneOver,
  doneStep,
  picking,
  doneNow,
  guided,
  rigFor,
  fixOf,
  place,
  turnTo,
} from './motion.js';
import { setDesk } from './workspace.js';

const rad = { theta: 0, phi: 1, r: 80 };
export let camTween = null;
export const insets = () => {
  const h = viewer.clientHeight,
    w = viewer.clientWidth,
    dock = !picking();
  return phone.matches ? { t: dock ? 50 : 34, b: dock ? 76 : 16, l: 16, r: 16, w, h } : { t: 66, b: dock ? 96 : 50, l: 56, r: 56, w, h };
};
// расстояние и цель считаются из габаритов, поэтому кадр подходит под любой экран
export function fitView(boxes, dir, pad = 1) {
  const d = V(dir).normalize(),
    up = new THREE.Vector3(0, 1, 0),
    right = new THREE.Vector3().crossVectors(up, d);
  if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
  right.normalize();
  const u = new THREE.Vector3().crossVectors(d, right);
  const all = new THREE.Box3();
  boxes.forEach((b) => all.union(b));
  const c = all.getCenter(new THREE.Vector3()),
    pts = [];
  for (const b of boxes)
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c);
      pts.push([p.dot(right) * pad, p.dot(u) * pad, p.dot(d) * pad]);
    }
  const m = insets(),
    tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
    th = (tv * m.w) / m.h,
    X0 = -1 + (2 * m.l) / m.w,
    X1 = 1 - (2 * m.r) / m.w,
    Y0 = -1 + (2 * m.b) / m.h,
    Y1 = 1 - (2 * m.t) / m.h;
  let cx = 0,
    cy = 0,
    D = 60;
  for (let it = 0; it < 14; it++) {
    D = desk.focus ? 2 : 10;
    for (const [x, y, z] of pts) {
      const dx = x - cx,
        dy = y - cy;
      D = Math.max(D, z + dx / (th * X1), z + dx / (th * X0), z + dy / (tv * Y1), z + dy / (tv * Y0));
    }
    let a = 9,
      b = -9,
      e = 9,
      f = -9;
    for (const [x, y, z] of pts) {
      const q = D - z;
      a = Math.min(a, (x - cx) / q / th);
      b = Math.max(b, (x - cx) / q / th);
      e = Math.min(e, (y - cy) / q / tv);
      f = Math.max(f, (y - cy) / q / tv);
    }
    cx += ((a + b) / 2 - (X0 + X1) / 2) * D * th * 0.8;
    cy += ((e + f) / 2 - (Y0 + Y1) / 2) * D * tv * 0.8;
  }
  return { target: c.addScaledVector(right, cx).addScaledVector(u, cy), dir: d, r: D };
}
export function setCam(v, ms = 0) {
  const s1 = new THREE.Spherical().setFromVector3(v.dir);
  s1.phi = THREE.MathUtils.clamp(s1.phi, 0.02, Math.PI - 0.02);
  const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  let dt = s1.theta - s0.theta;
  dt = Math.atan2(Math.sin(dt), Math.cos(dt));
  camTween = { t0: performance.now(), ms: calm ? 0 : ms, s0, th: dt, s1, r: v.r, a: controls.target.clone(), b: v.target };
  if (!camTween.ms) stepCam(performance.now());
}
export function stepCam(now) {
  const c = camTween,
    k = c.ms ? ease(clamp01((now - c.t0) / c.ms)) : 1;
  controls.target.lerpVectors(c.a, c.b, k);
  camera.position
    .setFromSpherical(
      new THREE.Spherical(c.s0.radius * Math.pow(c.r / c.s0.radius, k), c.s0.phi + (c.s1.phi - c.s0.phi) * k, c.s0.theta + c.th * k),
    )
    .add(controls.target);
  camera.lookAt(controls.target);
  if (k >= 1) camTween = null;
  live.dirty = true;
}
export const boxAt = (id, done) => {
  const p = byId[id],
    b = p.box.clone();
  if (p.spin) b.translate(axisOf(p).multiplyScalar(reach(p) * done(p.kf[0][0])));
  return b.applyMatrix4(matOf(p, done));
};
const tipsAt = (id, done) =>
  byId[id].stages
    .filter((g) => g.tip?.isGroup)
    .map((g) =>
      new THREE.Box3().setFromCenterAndSize(g.tipAt(done).p, new THREE.Vector3(1.6, 1.6, 1.6)).applyMatrix4(matOf(byId[id], done)),
    );
// некоторые шаги начинаются крупным планом: видно, куда заводить лопатку
export const undone = () => (state.dir > 0 ? state.t : 1 - state.t),
  nearNow = () => {
    const n = cur().near;
    return !!n && (!n.t || (state.dir > 0 && undone() < n.t));
  };

function viewNow() {
  if (guided() && cur().desk) {
    setDesk();
    const [b, d] = desk.frame();
    return fitView(b, d, 1);
  }
  if (state.mode === 'flow')
    return fitView([new THREE.Box3(new THREE.Vector3(-9.5, -9.5, -10), new THREE.Vector3(9.5, 9.5, 10))], [-0.7, 0.5, 1]);
  if (picking()) return fitView([boxAt('housing', () => 0)], [1.05, 0.6, 1.35], 1.05);
  if (state.mode === 'over') {
    const d = doneOver(state.explode);
    if (state.sel) {
      const p = byId[state.sel];
      return fitView([boxAt(p.id, d)], p.view || viewFor(p), p.fast ? 2 : 1.7);
    }
    const v = fitView(
      PARTS.filter((p) => !state.hidden.has(p.id) && !(p.fast && p.captive)).map((p) => boxAt(p.id, d)),
      [0.78, 0.42, 1],
      0.96,
    );
    live.fitR = v.r;
    return v;
  }
  const s = cur();
  if (nearNow()) {
    const [x, y, z, r] = s.near.b,
      c = V([x, y, z])
        .applyMatrix4(fixOf(s, doneStep(orderIdx(), 0)))
        .applyQuaternion(rigFor(s));
    return fitView([new THREE.Box3(c.clone().subScalar(r), c.clone().addScalar(r))], s.near.v || s.v, 1);
  }
  const i = orderIdx(),
    a = doneStep(i, 0),
    b = doneStep(i, 1),
    boxes = [],
    R = new THREE.Matrix4().makeRotationFromQuaternion(rigFor(s)),
    A = R.clone().multiply(fixOf(s, a)),
    B = R.clone().multiply(fixOf(s, b));
  for (const id of s.r || []) boxes.push(byId[id].box.clone().applyMatrix4(A));
  for (const id of new Set([...s.f, ...(s.hl || []).filter((id) => !byId[id].spin && !byId[id].stages.length && !byId[id].host)])) {
    boxes.push(boxAt(id, a).applyMatrix4(A));
    const y = boxAt(id, b).applyMatrix4(B);
    if (y.getCenter(new THREE.Vector3()).distanceTo(boxes[boxes.length - 1].getCenter(new THREE.Vector3())) > 0.1) boxes.push(y);
    if (s.hl?.includes(id) && !byId[id].spin && !byId[id].stages.length)
      for (const u of [0.5, 0.75]) {
        const c = doneStep(i, u);
        boxes.push(boxAt(id, c).applyMatrix4(R.clone().multiply(fixOf(s, c))));
      }
    if (s.hl?.includes(id)) boxes.push(...tipsAt(id, b).map((x) => x.applyMatrix4(B)));
  }
  return fitView(boxes, s.v, s.fpad || 1.12);
}
function viewFor(p) {
  const st = STEPS.find((s) => (s.hl || []).includes(p.id));
  if (st && state.explode < 0.9) return V(st.v).applyQuaternion(rigFor(st).invert()).toArray();
  return p.fast
    ? [p.axis[0] + 0.15, p.axis[1] + 0.3, p.axis[2] + (p.axis[2] < 0 ? 0 : 0.5)]
    : ['ramSlot', 'psuHeader', 'caps', 'ssd'].includes(p.id)
      ? [0.5, -1, 0.7]
      : p.host === 'motherboard'
        ? [0.5, 1.2, 0.8]
        : p.id === 'wifi'
          ? [0.5, 0.4, -1]
          : [0.8, 0.5, 1];
}
export const desk = makeDesk();
scene.add(desk.root);
// камера свободна: модель не поворачиваем, только плавно убираем сдвиг прошлого шага
export const hold = (ms) => {
  live.rigTween = {
    a: rig.quaternion.clone(),
    b: (live.rigTween?.b || rig.quaternion).clone(),
    p: model.position.clone(),
    m: model.quaternion.clone(),
    k: calm ? 1 : 0,
    t0: performance.now(),
    ms,
  };
  place(doneNow());
  live.dirty = true;
};
export const refit = (ms) => {
  turnTo(guided() ? cur() : null, ms);
  setCam(viewNow(), ms);
};
controls.addEventListener('start', () => {
  camTween = null;
  live.userCam = true;
  viewer.classList.add('dragging');
  $('#tip').classList.remove('show');
});
controls.addEventListener('end', () => viewer.classList.remove('dragging'));
controls.addEventListener('change', () => (live.dirty = true));
