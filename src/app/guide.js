// Переходы между шагами и проигрывание анимации
import { FULL } from '../content/index.js';
import { $, viewer, panel, calm, phone, byId, live } from './core.js';
import { state, seq, cur, pose } from './motion.js';
import { targets } from './look.js';
import { nearNow, desk, hold, refit } from './camera.js';
import { tagPool, setMarks } from './labels.js';
import { refresh, openPicker } from './picker.js';
import { renderGuide } from './panel.js';
import { setDesk } from './workspace.js';

export const playMs = (s) => {
  const n = (s.hl || []).reduce((a, id) => a + (byId[id].spin?.length || 0), 0);
  return s.desk
    ? s.id === 'desk'
      ? 7000
      : 4200
    : byId[s.hl?.[0]]?.num
      ? 9000
      : n
        ? n * 1700
        : { ram: 4200, mb: 5200, psu: 4200, inner: 3600, back: 3400, ssd: 3000 }[s.id] ||
          (/Off$|Plug$|^aux$|^main$/.test(s.id) ? 3200 : 2400);
};
const isAnim = (s) => s.desk || (s.id !== 'prep' && s.id !== 'clean' && !s.only);
export const save = () => {
  try {
    const { picks, custom, base, picking, dir, idx, was, follow, left } = state;
    localStorage.setItem('sm-guide2', JSON.stringify({ picks, custom, base, picking, dir, idx, was, follow, left }));
  } catch {}
};
export function startPlay(delay) {
  live.hintAt = performance.now();
  state.t = 0;
  pose();
  const s = cur();
  if (!isAnim(s)) {
    state.t = 1;
    pose();
    live.play = null;
    return;
  }
  live.play = { t0: performance.now() + (calm ? 0 : delay), ms: calm ? 1 : playMs(s) };
}
export function go(i, { first } = {}) {
  if (state.picking) {
    state.picking = false;
    refresh();
  }
  const n = seq().length,
    was = desk.root.visible;
  state.idx = Math.max(0, Math.min(n - 1, i));
  desk.focus = null;
  const s = cur(),
    turn = first || state.follow || s.desk || was;
  if (turn) live.userCam = false;
  if (s.desk) setDesk();
  targets();
  setMarks();
  tagPool.forEach((e) => (e.o = null));
  startPlay(first ? 700 : 1400);
  live.wasNear = nearNow();
  turn ? refit(first ? 0 : 900) : hold(500);
  save();
  renderGuide();
  updateDock();
  if (!first) showStep();
}
function showStep() {
  // после перехода инструкция сразу на виду
  if (!phone.matches) {
    panel.scrollTop = 0;
    return;
  }
  const top = panel.querySelector('.step').getBoundingClientRect().top + scrollY - viewer.clientHeight + 6;
  scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });
}
export function updateDock() {
  const n = seq().length,
    last = state.idx === n - 1;
  $('#progText').textContent = `Шаг ${state.idx + 1} из ${n}`;
  $('#progBar').style.width = ((state.idx + 1) / n) * 100 + '%';
  $('#prevBtn').disabled = !state.idx;
  $('#nextBtn span').textContent = last ? (state.dir > 0 ? 'К сборке' : 'Готово') : 'Далее';
  $('#dockGuide').hidden = state.mode !== 'guide' || state.picking;
  $('#replayBtn').hidden = state.mode !== 'guide' || state.picking || !isAnim(cur());
  $('#labelsBtn').hidden = state.mode === 'flow';
  $('#followBtn').hidden = state.mode !== 'guide' || state.picking;
}
export function next() {
  if (state.idx < seq().length - 1) return go(state.idx + 1);
  if (state.dir > 0) {
    state.dir = -1;
    return go(0);
  }
  Object.assign(state, { picks: [], custom: null, dir: 1, idx: 0, was: [], base: FULL });
  openPicker(true);
}
export const toTop = () => {
  panel.scrollTop = 0;
  if (phone.matches && scrollY > 60) scrollTo(0, 56);
};
export const count = (n, a, b, c) =>
  n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);
