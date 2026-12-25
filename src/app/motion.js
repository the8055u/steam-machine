// Состояние приложения и движение деталей: где стоит каждая деталь на каждом шаге
import * as THREE from 'three';
import { PARTS, FULL, pathTo } from '../content/index.js';
import { V } from '../model/shapes.js';
import { clamp01, ease, calm, byId, stepById, taskById, live } from './core.js';
import { rig, model } from './assembly.js';
import { desk } from './camera.js';

// done(шаг) от 0 до 1; сдвиги и повороты идут по цепочке и складываются с движением родителя
const rad3 = (r) => new THREE.Euler(...r.map(THREE.MathUtils.degToRad)),
  O = new THREE.Vector3(),
  Q1 = new THREE.Quaternion();
PARTS.forEach((p) => {
  p.pv = V(p.piv || [0, 0, 0]);
  p.kf?.forEach((k) => {
    k.to = V(k[1]);
    if (k[4]) k.q = new THREE.Quaternion().setFromEuler(rad3(k[4]));
  });
});
export const axisOf = (p) => V(p.axis || [0, -1, 0]),
  reach = (p) => p.kf[0].to.length();
export function matOf(p, done) {
  if (p.host) return matOf(byId[p.host], done);
  const m = new THREE.Matrix4();
  if (!p.spin && p.kf) {
    const over = state.mode === 'over',
      o = new THREE.Vector3(),
      q = new THREE.Quaternion();
    for (const k of p.kf) {
      const [id, , a = 0, b = 1, , only] = k;
      if (only === (over ? 1 : 2)) continue;
      const t = ease(clamp01((done(id) - a) / (b - a)));
      if (!t) continue;
      o.lerp(k.to, t);
      if (k.q && !over) q.slerp(k.q, t);
    }
    m.compose(o.add(p.pv).sub(p.pv.clone().applyQuaternion(q)), q, new THREE.Vector3(1, 1, 1));
  }
  return p.parent ? matOf(byId[p.parent], done).multiply(m) : m;
}
// винт сначала вывинчивается по резьбе, потом поднимается; винты в шаге идут по очереди
// винты идут строго по одному; on: этот винт крутится прямо сейчас. Рамка: два круга по номерам
export function turnOf(p, i, t) {
  const n = p.spin.length;
  if (p.num) {
    const r = t < 0.5 ? 0 : 1,
      x = clamp01((t * 2 - r) * n - i);
    return { u: (r + x) / 2, on: x > 0 && x < 1, done: !!r && x >= 1 };
  }
  const x = clamp01(t * n - i),
    end = p.captive ? 1 : 0.72;
  return { u: x, on: x > 0 && x < end, done: x >= end };
}
export function spinAt(p, i, t) {
  const { u } = turnOf(p, i, t);
  const w = p.spin[i],
    full = reach(p);
  if (p.captive) return { d: full * u, a: u * Math.PI * 2 * (p.num ? 3 : 4) };
  const k = clamp01(u / 0.72);
  return { d: w.len * k + (full - w.len) * ease(clamp01((u - 0.72) / 0.28)), a: k * Math.PI * 2 * 4 };
}
export const state = {
  mode: 'guide',
  picks: [],
  custom: null,
  base: FULL,
  picking: true,
  was: [],
  dir: 1,
  idx: 0,
  t: 0,
  explode: 0,
  sel: null,
  solo: null,
  hidden: new Set(),
  labels: true,
  follow: true,
  left: false,
  tab: 'parts',
};
// base: маршрут разборки. Сборка идёт в обратном порядке, шаги чистки в ней не нужны
export const seq = () => (state.dir > 0 ? state.base : state.base.filter((id) => !stepById[id].only).reverse());
export const route = (picks = state.picks) => pathTo([...picks.flatMap((id) => taskById[id].to), ...(state.custom ? [state.custom] : [])]);
export const cur = () => stepById[seq()[state.idx]],
  orderIdx = () => state.base.indexOf(cur().id);
const WIN = 6,
  WINDOWS = Object.fromEntries(FULL.map((id, i) => [id, i]));
export const doneOver = (P) => (id) => clamp01((P * (FULL.length - 1 + WIN) - WINDOWS[id]) / WIN);
export const doneStep = (i, t) => {
  const s = state.base,
    m = new Map(s.map((id, k) => [id, k < i ? 1 : k === i ? t : 0]));
  return (id) => m.get(id) || 0;
};
export const picking = () => state.mode === 'guide' && state.picking;
export function doneNow() {
  if (picking()) return () => 0;
  if (state.mode === 'over') return doneOver(state.explode);
  if (state.mode === 'flow') return () => 0;
  return doneStep(orderIdx(), state.dir > 0 ? state.t : 1 - state.t);
}
const _pq = new THREE.Quaternion(),
  _pp = new THREE.Vector3(),
  _ps = new THREE.Vector3(),
  _turn = new THREE.Quaternion(),
  YY = new THREE.Vector3(0, 1, 0);
export function pose() {
  const d = doneNow();
  for (const p of PARTS) {
    if (!p.host) {
      matOf(p, d).decompose(_pp, _pq, _ps);
      p.group.position.copy(_pp);
      p.group.quaternion.copy(_pq);
    }
    if (p.spin) {
      const t = d(p.kf[0][0]);
      if (p.spinT !== t) {
        p.spinT = t;
        p.spin.forEach((w, i) => {
          const r = spinAt(p, i, t);
          w.g.position.copy(w.at).addScaledVector(w.ax, r.d);
          w.g.quaternion.copy(w.q).premultiply(_turn.setFromAxisAngle(w.ax, r.a));
        });
      }
    }
    for (const s of p.stages) {
      const key = s.steps.map((id) => d(id)).join();
      if (s.key === key) continue;
      s.key = key;
      s.set(d);
      if (s.tip) {
        const a = s.tipAt(d);
        s.tip.position.copy(a.p);
        if (a.q) s.tip.quaternion.copy(a.q);
      }
    }
    if (p.twin) {
      matOf(byId.motherboard, d).decompose(p.twin.position, p.twin.quaternion, _ps);
    }
    p.tick?.(d);
  }
  if (guided() && cur().desk) desk.anim(cur().id, state.t);
  place(d);
  live.dirty = true;
}
// положение на столе: в шагах по фото, в остальных режимах обычное
export const guided = () => state.mode === 'guide' && !picking();
export function rigFor(s) {
  if (!s) return new THREE.Quaternion();
  const u = V(s.up),
    f = V(s.to),
    r = new THREE.Vector3().crossVectors(u, f);
  return new THREE.Quaternion()
    .setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, f))
    .invert()
    .premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(s.tilt || 0)));
}
export const fixOf = (s, d) => (s?.fix && state.follow ? matOf(byId[s.fix], d).invert() : new THREE.Matrix4());

export function place(d) {
  fixOf(guided() ? cur() : null, d).decompose(_pp, _pq, _ps);
  const k = live.rigTween ? live.rigTween.k : 1;
  if (k < 1) {
    model.position.lerpVectors(live.rigTween.p, _pp, k);
    model.quaternion.slerpQuaternions(live.rigTween.m, _pq, k);
    rig.quaternion.slerpQuaternions(live.rigTween.a, live.rigTween.b, k);
  } else {
    model.position.copy(_pp);
    model.quaternion.copy(_pq);
    if (live.rigTween) rig.quaternion.copy(live.rigTween.b);
    live.rigTween = null;
  }
}
export function turnTo(s, ms) {
  live.rigTween = {
    a: rig.quaternion.clone(),
    b: rigFor(s),
    p: model.position.clone(),
    m: model.quaternion.clone(),
    k: ms && !calm ? 0 : 1,
    t0: performance.now(),
    ms,
  };
  place(doneNow());
  live.dirty = true;
}
// что сейчас на столе: всё, что ещё соединено с деталями шага
export const detach = (p) => (p.captive || p.host || !p.kf?.length ? null : p.kf[p.kf.length - 1][0]);
export function shownAt(step, i) {
  const s = state.base,
    gone = new Set(s.slice(0, i)),
    root = new Map(PARTS.map((p) => [p.id, p.id])),
    find = (x) => {
      while (root.get(x) !== x) x = root.get(x);
      return x;
    };
  for (const p of PARTS) {
    const up = p.host || p.parent || (p.id !== 'heatsink' ? 'heatsink' : null);
    if (up && !gone.has(detach(p))) root.set(find(p.id), find(up));
  }
  const want = new Set([...(step.f || []), ...(step.hl || [])].map(find));
  return new Set(PARTS.filter((p) => want.has(find(p.id))).map((p) => p.id));
}
