// Подписи деталей, метки винтов и стрелки поверх модели
import * as THREE from 'three';
import { PARTS } from '../content/index.js';
import { V } from '../model/shapes.js';
import { $, viewer, tagsEl, leads, phone, byId, live } from './core.js';
import { camera, controls } from './scene.js';
import { rig, model } from './assembly.js';
import { axisOf, matOf, turnOf, spinAt, state, cur, orderIdx, doneStep, picking, doneNow, guided } from './motion.js';
import { insets, undone, desk } from './camera.js';
import { _p, _d, _q, _s } from './airflow.js';
import { pickedParts } from './picker.js';
import { GEAR_NAME, groups, setGear } from './workspace.js';
import { select } from './overview.js';

// в обзоре мелкие детали подписываются при приближении
const MAIN = new Set([
    'housing',
    'faceplate',
    'portCover',
    'backPanel',
    'fan',
    'heatsink',
    'motherboard',
    'ram',
    'ssd',
    'psu',
    'rearBoard',
    'hdmiBoard',
    'frontBoard',
    'microsd',
    'bracket',
  ]),
  MAIN_S = new Set(['housing', 'faceplate', 'fan', 'heatsink', 'motherboard', 'psu']);
export const tagPool = new Map();
let marks = [];
const proj = (v, world) => {
  _p.copy(v);
  if (!world) _p.applyMatrix4(model.matrixWorld);
  _p.project(camera);
  return { x: ((_p.x + 1) / 2) * viewer.clientWidth, y: ((1 - _p.y) / 2) * viewer.clientHeight, in: _p.z < 1 };
};
function tagPoint(p, d) {
  // у кабелей точка подписи едет вместе с ними
  const s = p.stages[0],
    M = matOf(p, d);
  if (!s || p.id === 'fan') return p.anchorV.clone().applyMatrix4(M);
  if (s.tip?.isGroup) return s.tip.position.clone().applyMatrix4(M);
  const a = s.mesh.geometry.getAttribute('position');
  return new THREE.Vector3().fromBufferAttribute(a, Math.floor(a.count * 0.62)).applyMatrix4(M);
}
const FLOW_TAGS = [
  ['fl1', 'Вход: щель вокруг лицевой панели', [0, 10.8, 11]],
  ['fl2', 'Вход: прорези в днище', [0, -10.6, 2]],
  ['fl3', 'Выход: задняя решётка', [0, 5, -12.5]],
];
function tagList() {
  if (state.mode === 'flow') return FLOW_TAGS.map(([id, t, p]) => ({ id, t, v: V(p), st: 1 }));
  if (!state.labels) return [];
  if (guided() && cur().desk) return desk.tags(GEAR_NAME).map((t) => ({ ...t, w: 1 }));
  const d = doneNow();
  const list = picking()
    ? pickedParts().map((id) => byId[id])
    : state.mode === 'guide'
      ? (cur().hl || []).map((id) => byId[id]).filter((p) => !p.fast && !p.host)
      : state.solo
        ? [byId[state.solo]]
        : PARTS.filter(
            (p) =>
              (!p.host &&
                !p.fast &&
                p.on &&
                ((state.explode > 0.5 && ((phone.matches ? MAIN_S : MAIN).has(p.id) || controls.getDistance() < live.fitR * 0.62)) ||
                  p.id === state.sel)) ||
              p.id === state.sel,
          );
  return list
    .filter((p) => p.vis * p.op > 0.3)
    .map((p) => ({ id: p.id, t: p.name, v: tagPoint(p, d), on: p.id === state.sel, big: p.big }));
}
export function layoutTags() {
  const W = viewer.clientWidth,
    H = viewer.clientHeight,
    m = insets(),
    used = new Set(),
    boxes = state.mode === 'flow' ? [[0, 0, phone.matches ? 176 : 220, phone.matches ? 100 : 112]] : [];
  let svg = '';
  const now = marks.length ? undone() : 0;
  for (const k of marks) {
    const q = proj(k.v(now));
    if (k.p) {
      const u = turnOf(k.p, k.i, now);
      k.el.classList.toggle('on', u.on);
      k.el.classList.toggle('done', u.done);
    }
    k.el.style.transform = `translate(${q.x}px,${q.y}px)`;
    k.el.hidden = !q.in;
    if (k.ax) {
      _d.copy(k.ax).transformDirection(model.matrixWorld);
      k.el.classList.toggle('cw', _d.dot(_s.copy(camera.position).sub(controls.target)) < 0 !== state.dir < 0);
    }
    boxes.push([q.x - 17, q.y - 17, q.x + 17, q.y + 17]);
  }
  if (guided() && cur().desk && !desk.focus) {
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => proj(V([i & 1 ? 8 : -8, i & 2 ? 7.4 : -8, i & 4 ? 8 : -8]), 1)),
      X = c.map((p) => p.x),
      Y = c.map((p) => p.y);
    boxes.push([Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]);
  }
  const list = tagList()
    .map((t) => ({ ...t, q: proj(t.v, t.w) }))
    .filter((t) => t.q.in && t.q.x > -20 && t.q.x < W + 20 && t.q.y > -20 && t.q.y < H + 20)
    .sort((a, b) => (b.on || 0) - (a.on || 0) || (b.big || 0) - (a.big || 0) || a.q.y - b.q.y);
  for (const t of list) {
    let e = tagPool.get(t.id);
    if (!e) {
      const el = document.createElement(t.st ? 'div' : 'button');
      el.className = 'tag' + (t.st ? ' static' : '');
      el.textContent = t.t;
      el.tabIndex = -1;
      if (!t.st) el.onclick = () => (state.mode === 'over' ? select(t.id, true) : e.gear && setGear(e.gear));
      tagsEl.append(el);
      e = { el, w: el.offsetWidth, h: el.offsetHeight, o: null };
      tagPool.set(t.id, e);
    }
    e.gear = t.gear;
    if (e.el.textContent !== t.t) {
      e.el.textContent = t.t;
      e.w = 0;
    }
    e.el.hidden = false;
    if (!e.w) {
      e.w = e.el.offsetWidth;
      e.h = e.el.offsetHeight;
    }
    used.add(t.id);
    e.el.classList.toggle('on', !!t.on);
    const fit = (ox, oy) => {
      const x = Math.min(W - e.w - 8, Math.max(8, t.q.x + ox - e.w / 2)),
        y = Math.min(H - m.b + 12 - e.h, Math.max(m.t - 12, t.q.y + oy - e.h / 2));
      return boxes.some((b) => x < b[2] + 4 && x + e.w > b[0] - 4 && y < b[3] + 3 && y + e.h > b[1] - 3) ? null : [x, y];
    };
    let at = e.o && fit(...e.o);
    if (!at) {
      const r0 = t.r ?? (t.st || t.big ? 0 : state.mode === 'guide' ? 46 : 32);
      out: for (let r = r0; r < 260; r += 14)
        for (let a = 0; a < (r ? 12 : 1); a++) {
          const an = ((t.dn ? 1 : -1) * Math.PI) / 2 + ((a % 2 ? 1 : -1) * Math.ceil(a / 2) * Math.PI) / 6,
            o = [Math.cos(an) * r * 1.5, Math.sin(an) * r];
          at = fit(...o);
          if (at) {
            e.o = o;
            break out;
          }
        }
    }
    if (!at) {
      e.el.hidden = true;
      continue;
    }
    e.el.style.transform = `translate(${at[0]}px,${at[1]}px)`;
    boxes.push([at[0], at[1], at[0] + e.w, at[1] + e.h]);
    const nx = Math.min(at[0] + e.w, Math.max(at[0], t.q.x)),
      ny = Math.min(at[1] + e.h, Math.max(at[1], t.q.y));
    if (Math.hypot(nx - t.q.x, ny - t.q.y) > 6)
      svg += `<line x1="${nx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${t.q.x.toFixed(1)}" y2="${t.q.y.toFixed(1)}"/>`;
  }
  for (const [id, e] of tagPool) if (!used.has(id)) e.el.hidden = true;
  leads.innerHTML = svg;
}
// стрелки показывают, куда крутить; если смотреть на винт с обратной стороны, направление зеркалится
const TURN =
  '<svg viewBox="-20 -20 40 40"><g><path d="M12.7 -7.300A14.700 14.700 0 0 0 -11.300 -9.400"/><path d="M-12.700 7.300A14.700 14.700 0 0 0 11.300 9.400"/><path class="hd" d="m-16.300 -5.200 1.700-8.300 6.300 5.200z"/><path class="hd" d="m16.300 5.200-1.700 8.300-6.300-5.200z"/></g></svg>';
export function setMarks() {
  marks.forEach((k) => k.el.remove());
  marks = [];
  if (state.mode !== 'guide' || state.picking) return;
  const s = cur(),
    i = orderIdx(),
    at = doneStep(i, 0);
  const add = (p, pos, label) => {
    const el = document.createElement('div'),
      sp = !!p.spin;
    el.className = 'mark' + (sp ? ' turn' : '');
    el.innerHTML = `${sp ? TURN + '<u></u>' : '<i></i>'}${label ? `<b>${label}</b>` : ''}`;
    tagsEl.append(el);
    const M = matOf(p, at),
      w = V(pos).applyMatrix4(M),
      ax = sp ? axisOf(p).transformDirection(M) : null;
    // номер едет вместе с вынутым винтом
    let n = 0;
    if (sp)
      p.spin.forEach((x, j) => {
        if (x.at.distanceTo(V(pos)) < p.spin[n].at.distanceTo(V(pos))) n = j;
      });
    if (sp && p.id === 'feet') {
      const g = groups().find((g) => g.part === 'feet');
      el.querySelector('b')?.remove();
      if (g) el.insertAdjacentHTML('beforeend', `<b>${g.from + n}</b>`);
    }
    const o = new THREE.Vector3();
    marks.push({
      el,
      p: sp ? p : null,
      i: n,
      v: (t) => {
        if (!sp) return w;
        const u = turnOf(p, n, t);
        return u.done && !p.captive ? o.copy(w).addScaledVector(ax, spinAt(p, n, t).d) : w;
      },
      ax,
    });
  };
  for (const p of s.fast) {
    const g = groups().find((g) => g.part === p.id);
    p.pos.forEach((q, n) => add(p, q, g ? g.from + n : p.num ? n + 1 : ''));
  }
  if (!(s.near?.t && state.dir < 0)) for (const [id, pos, l] of s.m || []) add(byId[id], pos, l);
}
let sideTxt = '';
export function sideLabel() {
  const d = camera.position.clone().sub(controls.target).normalize().applyQuaternion(_q.copy(rig.quaternion).invert()),
    a = [];
  if (d.y > 0.8) a.push('сверху');
  else if (d.y < -0.55) a.push('снизу');
  if (Math.abs(d.y) < 0.93) {
    if (Math.abs(d.z) > 0.38) a.push(d.z > 0 ? 'спереди' : 'сзади');
    if (Math.abs(d.x) > 0.55) a.push(d.x > 0 ? 'справа' : 'слева');
  }
  const t = 'Вид ' + a.slice(0, 2).join(' и ');
  if (t !== sideTxt) $('#side').textContent = sideTxt = t;
}
