// Запуск: режимы, кнопки, клавиши, сохранение прогресса и цикл отрисовки
import * as THREE from 'three';
import { PARTS, STEPS, TASKS, FULL, pathTo } from '../content/index.js';
import { $, clamp01, ease, viewer, panel, calm, byId, stepById, taskById, live } from './core.js';
import { renderer, scene, camera, controls } from './scene.js';
import { rig, model } from './assembly.js';
import { matOf, turnOf, state, seq, cur, doneOver, doneStep, doneNow, pose, guided, place } from './motion.js';
import { targets, paint } from './look.js';
import { camTween, fitView, setCam, stepCam, boxAt, nearNow, desk, hold, refit } from './camera.js';
import { flow, recolorFlow, updateFlow } from './airflow.js';
import { tagPool, layoutTags, setMarks, sideLabel } from './labels.js';
import { playMs, save, startPlay, go, updateDock, next, toTop } from './guide.js';
import { refresh, openPicker, start, togglePick } from './picker.js';
import { showPhoto } from './photos.js';
import { renderGuide } from './panel.js';
import { groups, setDesk, setGear, showSheet, printSheet } from './workspace.js';
import { setExplode, explodeTo, select, renderOver, renderFlow } from './overview.js';

function setMode(m, opt = {}) {
  state.mode = m;
  live.exTween = null;
  state.sel = state.solo = null;
  live.userCam = false;
  refresh();
  document.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === m));
  $('#dockGuide').hidden = m !== 'guide';
  $('#dockOver').hidden = m !== 'over';
  $('#dockFlow').hidden = m !== 'flow';
  $('#legend').hidden = m !== 'flow';
  flow.g.visible = m === 'flow';
  tagPool.forEach((e) => (e.o = null));
  toTop();
  if (m === 'guide') {
    if (state.picking && opt.idx == null) openPicker(true);
    else go(opt.idx ?? state.idx);
    return;
  }
  live.play = null;
  setMarks();
  targets();
  pose();
  updateDock();
  if (m === 'over') {
    renderOver();
    setExplode(state.explode);
    refit(800);
    if (state.explode === 0 && !state.seen) {
      state.seen = 1;
      explodeTo(1);
    }
  } else {
    renderFlow();
    refit(800);
  }
}
document.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => b.dataset.mode !== state.mode && setMode(b.dataset.mode)));
$('#prevBtn').onclick = () => go(state.idx - 1);
$('#nextBtn').onclick = next;
$('#replayBtn').onclick = () => {
  startPlay(500);
  live.wasNear = nearNow();
  if (!live.userCam && state.follow) refit(500);
}; // ракурс, который выбрал человек, не трогаем
const syncFollow = () => {
  $('#followBtn').setAttribute('aria-pressed', state.follow);
  $('#followBtn').title = state.follow ? 'Камера переходит к месту работы на каждом шаге' : 'Камера стоит на месте';
};
$('#followBtn').onclick = () => {
  state.follow = !state.follow;
  syncFollow();
  if (state.follow) {
    live.userCam = false;
    refit(700);
  } else hold(400);
  save();
};
$('#resetBtn').onclick = () => {
  live.userCam = false;
  if (desk.focus) setGear(null);
  if (state.mode === 'over' && state.sel) {
    state.solo = null;
    select(null);
  }
  refit(600);
};
const syncLabels = () => {
  $('#labelsBtn').setAttribute('aria-pressed', state.labels);
  live.dirty = true;
};
$('#labelsBtn').onclick = () => {
  state.labels = !state.labels;
  syncLabels();
};
$('#explodeBtn').onclick = () => {
  live.userCam = false;
  if (state.sel) select(null);
  explodeTo(state.explode > 0.5 ? 0 : 1);
};
$('#explode').oninput = (e) => {
  live.exTween = null;
  if (state.sel) select(null);
  setExplode(e.target.value / 100);
  if (!live.userCam) refit(0);
};
$('#playBtn').onclick = (e) => {
  flow.playing = !flow.playing;
  e.currentTarget.textContent = flow.playing ? 'Пауза' : 'Пуск';
};
if (calm) $('#playBtn').textContent = 'Пуск';
$('#load').oninput = (e) => {
  flow.load = e.target.value / 100;
  e.target.style.setProperty('--p', (e.target.value - 20) / 0.8 + '%');
  $('#loadVal').textContent = e.target.value + ' %';
  recolorFlow();
  updateFlow(0);
};
$('#load').style.setProperty('--p', '75%');
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.gear) return setGear(d.gear);
  if ('sheet' in d) return showSheet();
  if ('print' in d) return printSheet();
  if (d.hand) {
    state.left = d.hand === 'l';
    save();
    setDesk();
    state.t = 1;
    live.play = null;
    pose();
    renderGuide();
    return refit(500);
  }
  if (d.ph) return showPhoto(+d.ph);
  if ('zoom' in d) {
    $('#zoom').classList.remove('page');
    showPhoto(live.phN);
    return $('#zoom').showModal();
  }
  if (d.go) go(+d.go);
  else if (d.dir) {
    if (+d.dir !== state.dir) {
      const id = cur().id;
      state.dir = +d.dir;
      go(Math.max(0, seq().indexOf(id)));
    }
  } else if (d.tab) {
    state.tab = d.tab;
    renderOver();
    $('#t-' + d.tab).focus();
  } else if (d.part) select(d.part, true);
  else if (d.eye) {
    state.hidden.has(d.eye) ? state.hidden.delete(d.eye) : state.hidden.add(d.eye);
    targets();
    renderOver();
    live.dirty = true;
  } else if (d.step) {
    if (state.picking || !state.base.includes(d.step)) {
      Object.assign(state, { picks: [], custom: d.step, was: [], dir: 1, idx: 0, base: pathTo([d.step]) });
      setMode('guide', { idx: 0 });
    } else setMode('guide', { idx: seq().indexOf(d.step) });
  } else if (d.flow) {
    state.sel = state.sel === d.flow ? null : d.flow;
    targets();
    renderFlow();
    live.dirty = true;
  } else if (d.act === 'edit') openPicker();
  else if (d.act === 'start') start();
  else if (d.act === 'again') start(true);
  else if (d.act === 'list') {
    select(null);
    live.userCam = false;
    refit(700);
  } else if (d.act === 'solo') {
    state.solo = state.solo ? null : state.sel;
    targets();
    renderOver();
    live.dirty = true;
  } else if (d.act === 'hide') {
    state.hidden.add(state.sel);
    select(null);
    live.userCam = false;
    refit(700);
  } else if (d.act === 'showall') {
    state.hidden.clear();
    targets();
    renderOver();
    live.dirty = true;
  }
});
panel.addEventListener('change', (e) => {
  if (e.target.dataset.task) togglePick(e.target.dataset.task, e.target.checked);
});
addEventListener('keydown', (e) => {
  if (state.mode !== 'guide' || state.picking || e.metaKey || e.ctrlKey || e.altKey || /SELECT|INPUT/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight' && state.idx < seq().length - 1) go(state.idx + 1);
  if (e.key === 'ArrowLeft') go(state.idx - 1);
});
const ray = new THREE.Raycaster(),
  ptr = new THREE.Vector2();
let down = null,
  hov = 0;
const pick = (e) => {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  ray.setFromCamera(ptr, camera);
  const ms = [];
  for (const p of PARTS) if (p.vis * p.op > 0.5) ms.push(...p.meshes);
  return ray.intersectObjects(ms, false).find((h) => !h.object.userData.mat.alphaMap)?.object.userData.part;
};
renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const p = pick(e);
  if (state.mode === 'over') {
    if (p) select(p.id, false);
    else if (state.sel) select(null);
  } else if (p && e.pointerType !== 'mouse') tipAt(e, p);
});
const tipAt = (e, p) => {
  const t = $('#tip'),
    r = viewer.getBoundingClientRect();
  t.textContent = p.name;
  t.classList.add('show');
  t.style.transform = `translate(${Math.min(r.width - t.offsetWidth - 8, e.clientX - r.left + 14)}px,${Math.max(8, e.clientY - r.top - 34)}px)`;
};
renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || e.buttons || performance.now() - hov < 60) return;
  hov = performance.now();
  const p = pick(e);
  viewer.classList.toggle('hovering', !!p && state.mode === 'over');
  if (p) tipAt(e, p);
  else $('#tip').classList.remove('show');
});
renderer.domElement.addEventListener('pointerleave', () => $('#tip').classList.remove('show'));
const root = document.documentElement;
try {
  const t = localStorage.getItem('sm-theme');
  if (t) root.dataset.theme = t;
} catch {}
$('#themeBtn').onclick = () => {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try {
    localStorage.setItem('sm-theme', root.dataset.theme);
  } catch {}
};

let last = performance.now(),
  W0 = 0,
  H0 = 0;
export function resize() {
  const w = viewer.clientWidth,
    h = viewer.clientHeight;
  if (!w || !h || (w === W0 && h === H0)) return;
  W0 = w;
  H0 = h;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!live.userCam) refit(0);
  tagPool.forEach((e) => (e.o = null));
  live.dirty = true;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (live.rigTween) {
    live.rigTween.k = ease(clamp01((now - live.rigTween.t0) / live.rigTween.ms));
    place(doneNow());
    live.dirty = true;
  }
  if (camTween) stepCam(now);
  else controls.update();
  if (live.play && now >= live.play.t0) {
    state.t = clamp01((now - live.play.t0) / live.play.ms);
    pose();
    if (state.t >= 1) live.play = null;
    const n = guided() && nearNow();
    if (n !== live.wasNear) {
      live.wasNear = n;
      if (!live.userCam && state.follow && cur().near?.t) refit(1000);
    }
  }
  if (live.exTween) {
    const k = clamp01((now - live.exTween.t0) / live.exTween.ms);
    setExplode(live.exTween.a + (live.exTween.b - live.exTween.a) * k);
    if (!live.userCam) refit(0);
    if (k >= 1) {
      live.exTween = null;
      live.dirty = true;
    }
  }
  if (state.mode === 'flow' && flow.playing) {
    updateFlow(dt);
    byId.fan.rotor.rotation.z -= dt * (4 + 14 * flow.load);
    live.dirty = true;
  }
  if (desk.fade(guided() && !!cur().desk, dt * 4)) live.dirty = true;
  if (paint(dt)) live.dirty = true;
  if (!live.dirty) return;
  live.dirty = false;
  renderer.render(scene, camera);
  layoutTags();
  sideLabel();
}
recolorFlow();
updateFlow(0);
syncLabels();
try {
  const s = JSON.parse(localStorage.getItem('sm-guide2')),
    ok = (l) => Array.isArray(l) && l.every((id) => stepById[id]);
  if (s && ok(s.base) && s.base.length && ok(s.was) && s.picks.every((id) => taskById[id]) && (!s.custom || stepById[s.custom])) {
    Object.assign(state, {
      picks: s.picks,
      custom: s.custom,
      base: s.base,
      was: s.was,
      picking: !!s.picking || !(s.picks.length || s.custom),
      dir: s.dir < 0 ? -1 : 1,
      follow: s.follow !== false,
      left: !!s.left,
    });
    let k = s.idx | 0;
    // маршрут сохранён до появления первых двух шагов
    if (!s.base.includes('desk')) {
      const add = s.base.includes('prep') ? ['desk', 'tools'] : ['desk'];
      state.base = [...add, ...s.base];
      if (state.dir > 0 && k) k += add.length;
    }
    state.idx = Math.min(seq().length - 1, Math.max(0, k));
  }
} catch {}
syncFollow();
camera.position.set(40, 25, 60);
if (state.picking) {
  openPicker(true);
  refit(0);
} else {
  refresh();
  go(state.idx, { first: true });
}
PARTS.forEach((p) => {
  p.vis = p.on ? 1 : 0;
  p.op = p.opT;
});
$('#loading').remove();
new ResizeObserver(resize).observe(viewer);
requestAnimationFrame(frame);
// для отладки из консоли: npm run dev или ?debug в адресе
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug'))
  window.__sm = {
    state,
    PARTS,
    STEPS,
    TASKS,
    FULL,
    pathTo,
    seq,
    start,
    openPicker,
    togglePick,
    go,
    setMode,
    setExplode,
    select,
    refit,
    pose,
    byId,
    boxAt,
    doneStep,
    doneOver,
    camera,
    controls,
    skip() {
      live.play = null;
      live.hintAt = -1e9;
      state.t = 1;
      pose();
      PARTS.forEach((p) => {
        p.vis = p.on ? 1 : 0;
        p.op = p.opT;
        p.glow = p.glowT;
      });
      if (camTween) {
        camTween.ms = 0;
        stepCam(performance.now());
      }
      if (live.rigTween) {
        live.rigTween.k = 1;
        place(doneNow());
      }
    },
    setCam,
    fitView,
    matOf,
    desk,
    setGear,
    groups,
    turnOf,
    rig,
    model,
    THREE,
    playMs,
  };
