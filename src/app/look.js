// Вид деталей: видимость, подсветка, прозрачность
import * as THREE from 'three';
import { PARTS } from '../content/index.js';
import { clamp01, calm, byId, SHELL, live } from './core.js';
import { state, cur, orderIdx, picking, guided, shownAt } from './motion.js';
import { heatMat } from './airflow.js';
import { pickedParts } from './picker.js';

const ACCENT = new THREE.Color(0x2f7bff),
  COPPER = new THREE.Color(0xff7a1a);
export function targets() {
  const pk = picking(),
    g = state.mode === 'guide' && !pk,
    st = g ? cur() : null,
    shown = g ? shownAt(st, orderIdx()) : null,
    hl = new Set(pk ? pickedParts() : g ? st.hl || [] : state.sel ? [state.sel] : []);
  for (const p of PARTS) {
    let on = pk || (g ? shown.has(p.id) : !state.hidden.has(p.id) && !(p.host && state.hidden.has(p.host))),
      op = 1;
    if (state.mode === 'flow' && (SHELL.has(p.id) || p.cat === 'Винты')) op = 0.07;
    if (pk) {
      if (hl.size && !hl.has(p.id) && !hl.has(p.host)) op = 0.06;
    } else if (!g && state.solo) on = p.id === state.solo || p.host === state.solo;
    else if (
      !g &&
      state.sel &&
      p.id !== state.sel &&
      p.host !== state.sel &&
      (state.explode < 0.9 || state.mode === 'flow' || byId[state.sel].host || byId[state.sel].fast)
    )
      op = Math.min(op, 0.1);
    p.on = on;
    if (g && st.gh?.includes(p.id)) op = 0.16;
    p.opT = op;
    p.glowT = hl.has(p.id) ? 1 : 0;
  }
}
let hint = 1; // подсветка детали вспыхивает в начале шага и гаснет, дальше виден её настоящий цвет
export function paint(dt) {
  let busy = false;
  const h = guided() ? 0.16 + 0.84 * (1 - clamp01((performance.now() - live.hintAt - 1500) / 900)) : 1;
  if (h !== hint) {
    hint = h;
    busy = true;
  }
  const k = calm ? 1 : Math.min(1, dt * 7);
  for (const p of PARTS) {
    const tv = p.on ? 1 : 0;
    for (const [a, t] of [
      ['vis', tv],
      ['op', p.opT],
      ['glow', p.glowT],
    ]) {
      const d = t - p[a];
      if (Math.abs(d) > 0.004) {
        p[a] += d * k;
        busy = true;
      } else p[a] = t;
    }
    const o = p.vis * p.op;
    for (const m of p.meshes) m.visible = o > 0.01;
    const heat = state.mode === 'flow' && o > 0.6 && p.id !== state.sel;
    for (const m of p.meshes) m.material = heat && !m.userData.mat.userData.noHL && !m.userData.mat.alphaMap ? heatMat : m.userData.mat;
    for (const m of p.mats) {
      const a = o < 0.995,
        tr = a || m.userData.tr;
      if (m.transparent !== tr) {
        m.transparent = tr;
        m.needsUpdate = true;
      }
      m.opacity = m.userData.op * o;
      m.depthWrite = o > 0.5;
      if (m.alphaMap) {
        const at = 0.5 * o;
        if (m.alphaTest !== at) m.alphaTest = Math.max(0.01, at);
      }
      if (!m.userData.noHL && m.emissive) {
        m.emissive.copy(p.fast ? COPPER : ACCENT);
        m.emissiveIntensity = p.glow * hint * (p.fast ? 0.3 : p.big ? 0.035 : picking() ? 0.4 : 0.1);
      }
    }
  }
  return busy;
}
