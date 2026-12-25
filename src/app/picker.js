// Экран «Что нужно сделать?» и сборка маршрута
import { PARTS, TASKS, pathTo, UNTOUCHED } from '../content/index.js';
import { panel, IC, stepById, ALL, taskById, live } from './core.js';
import { state, seq, route, picking, pose, detach } from './motion.js';
import { targets } from './look.js';
import { refit } from './camera.js';
import { tagPool, setMarks } from './labels.js';
import { save, go, updateDock, toTop, count } from './guide.js';
import { resize } from './index.js';

export const refresh = () => {
  document.body.classList.toggle('picking', picking());
  resize();
};
export const pickedParts = () => [...new Set(state.picks.flatMap((id) => taskById[id].p))];
// шаги, которые уже сделаны: в сборке это всё, что ещё не вернули на место
const doneSteps = () => {
  const s = seq();
  return state.dir > 0 ? s.slice(0, state.idx) : s.slice(state.idx).length ? [...s.slice(state.idx), 'desk', 'tools'] : [];
};
export function openPicker(fresh) {
  if (!fresh && !state.picking) state.was = state.idx || state.dir < 0 ? state.base.filter((id) => doneSteps().includes(id)) : [];
  state.picking = true;
  live.play = null;
  live.userCam = false;
  refresh();
  setMarks();
  targets();
  pose();
  tagPool.forEach((e) => (e.o = null));
  refit(800);
  updateDock();
  renderPicker();
  save();
  toTop();
}
export function start(again) {
  // сделанные шаги остаются первыми, остальные добираются по порядку
  const was = again ? [] : state.was,
    need = route();
  state.base = [...was, ...need.filter((id) => !was.includes(id))];
  state.dir = 1;
  state.was = [];
  go(Math.min(was.length, state.base.length - 1));
}
function summary() {
  const r = route(),
    left = r.filter((id) => !state.was.includes(id)),
    n = left.length,
    f = left
      .flatMap((id) => stepById[id].fast)
      .filter((p) => !p.captive)
      .reduce((a, p) => a + p.count, 0),
    stay = UNTOUCHED.filter(([id]) => !r.includes(id)).map((x) => x[1]),
    has = state.picks.length > 0;
  return `<div class="sum">${
    has
      ? `<b>${count(n, 'шаг', 'шага', 'шагов')}${state.was.length ? ' осталось' : ''}</b>${[
          f ? count(f, 'винт', 'винта', 'винтов') : '',
          left.includes('feet') ? '4 ножки' : '',
        ]
          .filter(Boolean)
          .map((t) => ', ' + t)
          .join('')}${stay.length ? `<span>Не трогаем: ${stay.join(', ')}</span>` : ''}`
      : '<span>Отметьте хотя бы один пункт</span>'
  }</div>
    <div class="go">${state.was.length ? `<button class="btn btn-secondary" data-act="again" ${has ? '' : 'disabled'}>Начать заново</button>` : ''}<button class="btn btn-primary" data-act="start" ${has && n ? '' : 'disabled'}>${state.was.length ? 'Продолжить' : 'Начать'}</button></div>`;
}
function cost(t) {
  const base = route(),
    own = pathTo(t.to);
  if (state.picks.includes(t.id) || !state.picks.length) return count(own.length, 'шаг', 'шага', 'шагов');
  const add = own.filter((id) => !base.includes(id)).length;
  return add ? '+' + count(add, 'шаг', 'шага', 'шагов') : 'по пути';
}
function renderPicker() {
  panel.innerHTML = `<div class="picker"><h2>Что нужно сделать?</h2><p class="lead">Отметьте всё, что нужно. Маршрут соберётся только из необходимых шагов.</p>
    ${TASKS.map(([g, l]) => `<fieldset><legend>${g}</legend>${l.map((t) => `<label class="task"><input type="checkbox" data-task="${t.id}" ${state.picks.includes(t.id) ? 'checked' : ''}><i>${IC.check}</i><span><b>${t.t}</b><small>${t.d}</small></span><em>${cost(t)}</em></label>`).join('')}</fieldset>`).join('')}
    <div class="foot" aria-live="polite">${summary()}</div></div>`;
}
export function togglePick(id, on) {
  state.custom = null;
  state.picks = ALL.map((t) => t.id).filter((x) => (x === id ? on : state.picks.includes(x)));
  for (const t of ALL) panel.querySelector(`[data-task="${t.id}"]`).closest('label').querySelector('em').textContent = cost(t);
  panel.querySelector('.foot').innerHTML = summary();
  targets();
  tagPool.forEach((e) => (e.o = null));
  live.dirty = true;
  save();
}
export const planName = () => {
  const l = state.custom ? ['Снять: ' + stepName(state.custom)] : state.picks.map((id) => taskById[id].n),
    s = l.length > 3 ? l.slice(0, 2).join(', ') + ` и ещё ${l.length - 2}` : l.join(', ');
  return s[0].toUpperCase() + s.slice(1);
};
const stepName = (id) => {
  const p = PARTS.find((p) => detach(p) === id && !p.fast) || PARTS.find((p) => detach(p) === id);
  return p
    ? p.name
        .toLowerCase()
        .replace('ssd', 'SSD')
        .replace('hdmi', 'HDMI')
        .replace('displayport', 'DisplayPort')
        .replace('microsd', 'microSD')
        .replace('usb', 'USB')
        .replace('ethernet', 'Ethernet')
    : stepById[id].t;
};
