// Первые два шага: стол, инструменты и лист для винтов
import * as THREE from 'three';
import { TOOLS, TABLE, DRIVER_SHAFT } from '../content/index.js';
import { makeCtx, buildScrews, V } from '../model/shapes.js';
import { gearModel } from '../model/desk.js';
import { sheetGroups, places, sheetSVG, svgUrl, drawSVG, sheetPDF } from '../sheet.js';
import { $, panel, calm, phone, byId, stepById, live } from './core.js';
import { renderer, scene, camera } from './scene.js';
import { state, cur, pose } from './motion.js';
import { desk, refit } from './camera.js';
import { tagPool } from './labels.js';
import { count } from './guide.js';
import { planName } from './picker.js';

const TOOL = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
export const GEAR_NAME = Object.fromEntries(TOOLS.map((t) => [t.id, t.name]));
const table = () => (TABLE.bigTableSteps.some((id) => state.base.includes(id)) ? TABLE.big : TABLE.normal);
const driverShaft = () => DRIVER_SHAFT.find((x) => !x.step || state.base.includes(x.step));
// шаги маршрута, где нужен инструмент
const usedIn = (t) => (t.match ? state.base.filter((id) => (stepById[id].tool || []).some((x) => t.match.test(x))) : []);
const gear = () => TOOLS.filter((t) => (t.with ? state.base.includes(t.with) : usedIn(t).length)).map((t) => t.id);
export const fill = (t) => {
  const [W, D] = table();
  return t
    .replace('{W}', W)
    .replace('{D}', D)
    .replace('{R}', state.left ? 'слева' : 'справа')
    .replace('{L}', state.left ? 'Справа' : 'Слева');
};
let _gk = '',
  _g = [];
export function groups() {
  const k = state.base.join();
  if (k !== _gk) {
    _gk = k;
    _g = sheetGroups(state.base, stepById, byId);
  }
  return _g;
}
const stayed = () =>
  state.base
    .flatMap((id) => stepById[id].fast)
    .filter((p) => p.captive)
    .map((p) => p.name.toLowerCase());
const sheetOf = (opt) =>
  sheetSVG(groups(), { title: planName() + ', ' + count(state.base.length, 'шаг', 'шага', 'шагов'), stay: stayed(), ...opt });
let paperKey = '';
export function setDesk() {
  const [W, D] = table();
  desk.layout({ W, D, gear: gear(), left: state.left, shaft: driverShaft().length });
  const k = state.base.join() + planName();
  if (k !== paperKey) {
    paperKey = k;
    drawSVG(sheetOf(), 2376, 1680)
      .then((c) => {
        if (paperKey === k) {
          desk.setPaper(c);
          live.dirty = true;
        }
      })
      .catch(() => {});
  }
}
export function setGear(id) {
  desk.focus = !id || desk.focus === id ? null : id;
  if (state.t < 1) {
    live.play = null;
    state.t = 1;
  }
  pose();
  panel.querySelectorAll('[data-gear]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.gear === desk.focus));
  tagPool.forEach((e) => (e.o = null));
  live.userCam = false;
  refit(800);
  if (phone.matches && desk.focus) scrollTo({ top: 56, behavior: calm ? 'auto' : 'smooth' });
}
// превью рисует тот же рендер, что и сцену
const shots = {};
function thumb(key, g, dir, w, h, box) {
  if (shots[key]) return shots[key];
  const sc = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(16, w / h, 0.1, 900),
    d = V(dir).normalize();
  sc.environment = scene.environment;
  sc.add(g, cam, new THREE.AmbientLight(0xffffff, 1.7));
  for (const [x, y, z, i] of [
    [-9, 11, 5, 1.9],
    [11, 2, 4, 0.9],
  ]) {
    const l = new THREE.DirectionalLight(0xffffff, i);
    l.position.set(x, y, z);
    cam.add(l, l.target);
    l.target.position.set(0, 0, -10);
  }
  const b = box || new THREE.Box3().setFromObject(g),
    c = b.getCenter(new THREE.Vector3()),
    r = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize(),
    u = new THREE.Vector3().crossVectors(d, r),
    tv = Math.tan((8 * Math.PI) / 180) * 0.9;
  let D = 0;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c);
    D = Math.max(D, p.dot(d) + Math.abs(p.dot(u)) / tv, p.dot(d) + Math.abs(p.dot(r)) / tv / cam.aspect);
  }
  cam.position.copy(c).addScaledVector(d, D);
  cam.near = Math.max(0.02, D * 0.05);
  cam.updateProjectionMatrix();
  cam.lookAt(c);
  const s = renderer.getSize(new THREE.Vector2()),
    pr = renderer.getPixelRatio(),
    cv = document.createElement('canvas');
  cv.width = w * 2;
  cv.height = h * 2;
  renderer.setPixelRatio(1);
  renderer.setSize(w * 2, h * 2, false);
  renderer.render(sc, cam);
  cv.getContext('2d').drawImage(renderer.domElement, 0, 0);
  renderer.setPixelRatio(pr);
  renderer.setSize(s.x, s.y, false);
  renderer.render(scene, camera);
  live.dirty = true;
  g.traverse((o) => o.geometry?.dispose());
  return (shots[key] = cv.toDataURL('image/png'));
}
const gearShot = (id) =>
  thumb(
    id,
    gearModel(id).g,
    ['driver', 'spudger', 'tweezers', 'brush', 'paste', 'swabs'].includes(id) ? [1, 0.9, 0.35] : gearModel(id).r.view,
    120,
    84,
  );
const star = (x, d, on) => {
  const k = 13,
    P = Array.from({ length: 73 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2,
        r = (d / 2) * k * (0.867 + 0.133 * Math.cos(a * 6));
      return `${(x + r * Math.cos(a)).toFixed(2)} ${(30 + r * Math.sin(a)).toFixed(2)}`;
    }).join('L'),
    q = (d / 2) * k;
  return `<path d="M${P}Z" class="${on ? 'st on' : 'st'}"/>${on ? `<path class="dm" d="M${x - q} 52v6M${x + q} 52v6M${x - q} 55H${x + q}"/>` : ''}`;
};
export function gearBlock() {
  const l = gear(),
    { length: S, text: deep } = driverShaft(),
    rest = l.filter((id) => id !== 'driver'),
    used = (id) => {
      const n = usedIn(TOOL[id]).length;
      return n ? `<em>${count(n, 'шаг', 'шага', 'шагов')}</em>` : '';
    };
  const drv = l.includes('driver')
    ? `<div class="drv"><button class="wide" data-gear="driver" aria-pressed="false" aria-label="Показать отвёртку крупно"><img src="${thumb('drv' + S, gearModel('driver', { shaft: S }).g, [1, 0.75, 0.12], 340, 74)}" width="340" height="74" alt="Тонкая отвёртка с рифлёной ручкой"></button><b>Отвёртка Torx T8 ${used('driver')}</b><p>${deep}</p>
    <div class="trio"><button data-gear="tip" aria-pressed="false"><img src="${tipShot(S)}" width="110" height="84" alt="Жало T8: звезда с шестью лучами"><span>Жало</span></button><div><img src="${screwShot()}" width="110" height="84" alt="Головка винта с шестилучевым шлицем"><span>Шлиц винта</span></div><div><svg viewBox="0 0 110 84" aria-hidden="true">${star(19, 2.1)}${star(55, 2.4, 1)}${star(92, 2.6)}<text x="19" y="74">T7</text><text x="55" y="74" class="on">2,4 мм</text><text x="92" y="74">T9</text></svg><span>Размер T8</span></div></div>
    <p>Не перепутайте с соседними размерами. T7 (2,1 мм) болтается и срывает шлиц, T9 (2,6 мм) не войдёт.</p></div>`
    : '';
  return `<div class="hand" role="group" aria-label="Рабочая рука"><span>Рабочая рука</span><button data-hand="l" aria-pressed="${state.left}">Левая</button><button data-hand="r" aria-pressed="${!state.left}">Правая</button></div>
    <h3 class="sub">Что понадобится</h3>${drv}<div class="gears">${rest.map((id) => `<button class="gear" data-gear="${id}" aria-pressed="false"><img src="${gearShot(id)}" width="72" height="50" alt=""><span><b>${GEAR_NAME[id]}</b><small>${TOOL[id].text}</small></span>${used(id)}</button>`).join('')}</div>
    ${groups().length ? `<h3 class="sub">Лист для винтов</h3><p class="lead">Подсказка, в каком порядке выкладывать винты. Место с номером есть у каждого винта, те же номера видны на модели. При сборке берите винты с конца.</p><button class="sheet" data-sheet aria-label="Открыть лист крупно">${sheetOf({ w: 'width="100%"' })}</button>${sheetBtns()}` : ''}`;
}
const tipShot = (S) =>
  shots['tip' + S] ||
  (() => {
    const { g, r } = gearModel('driver', { shaft: S }),
      p = V(r.tip);
    return thumb(
      'tip' + S,
      g,
      [0.8, 0.55, -1],
      110,
      84,
      new THREE.Box3(p.clone().add(V([-0.26, -0.24, -0.02])), p.clone().add(V([0.26, 0.24, 0.62]))),
    );
  })();
const screwShot = () =>
  shots.screw ||
  (() => {
    const g = new THREE.Group(),
      q = { id: 'x', len: 5.1, pos: [[0, 0, 0]], axis: [0, 1, 0], group: g };
    buildScrews(makeCtx(q), q);
    return thumb('screw', g, [0.35, 1, 0.6], 110, 84);
  })();
const sheetBtns = () =>
  `<div class="sheet-act"><button class="btn btn-secondary btn-s" data-print>Распечатать</button><a class="btn btn-secondary btn-s" data-pdf="dl" download="Лист для винтов Steam Machine.pdf" aria-disabled="true">Скачать PDF</a><a class="btn btn-secondary btn-s" data-pdf="tab" target="_blank" rel="noopener" aria-disabled="true">Открыть в новой вкладке</a></div>`;
// на шагах с винтами: куда их положить или откуда взять
export function sheetHint(s) {
  const g = groups().find((g) => g.step === s.id);
  if (!g) return '';
  const i = state.base.indexOf(s.id),
    done = groups()
      .filter((x) => state.base.indexOf(x.step) < i)
      .map((x) => x.part);
  return `<div class="hint"><button class="sheet" data-sheet aria-label="Открыть лист крупно">${sheetOf({ w: 'width="100%"', cur: g.part, done })}</button><div><b>${state.dir > 0 ? 'Положите на лист' : 'Возьмите с листа'}: ${places(g)}</b><span>${state.dir > 0 ? 'Номера те же, что на модели.' : g.n > 1 ? `Закручивайте с ${g.from + g.n - 1} по ${g.from}.` : 'Номер тот же, что на модели.'}</span><a class="link" data-pdf="tab" target="_blank" rel="noopener" aria-disabled="true">Открыть лист</a></div></div>`;
}
const curSheet = () => {
  const s = cur(),
    g = groups().find((g) => g.step === s.id),
    i = state.base.indexOf(s.id);
  return sheetOf(
    s.desk || !g
      ? {}
      : {
          cur: g.part,
          done: groups()
            .filter((x) => state.base.indexOf(x.step) < i)
            .map((x) => x.part),
        },
  );
};
export function showSheet() {
  $('#zoomImg').src = svgUrl(curSheet());
  $('#zoom').classList.add('single', 'page');
  $('#zoom').showModal();
}
export function printSheet() {
  $('#print').innerHTML = sheetOf();
  document.body.classList.add('printing');
  addEventListener(
    'afterprint',
    () => {
      document.body.classList.remove('printing');
      $('#print').innerHTML = '';
    },
    { once: true },
  );
  print();
}
let pdf = { key: '', url: '' };
export async function sheetFile() {
  const key = state.base.join() + planName();
  if (pdf.key !== key) {
    const old = pdf.url;
    pdf = { key, url: '' };
    if (old) setTimeout(() => URL.revokeObjectURL(old), 6e4);
    const me = pdf;
    me.url = URL.createObjectURL(await sheetPDF(sheetOf()));
    if (pdf !== me) return;
  }
  if (pdf.url)
    panel.querySelectorAll('[data-pdf]').forEach((a) => {
      a.href = pdf.url;
      a.removeAttribute('aria-disabled');
    });
}
