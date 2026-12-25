// Режим «Обзор»: список деталей и разнесённый вид; тексты режима «Воздух»
import { GROUPS, PARTS, STEPS, pathTo, SPECS, SOURCES } from '../content/index.js';
import { $, panel, calm, IC, byId, live } from './core.js';
import { state, pose } from './motion.js';
import { targets } from './look.js';
import { refit } from './camera.js';
import { updateDock, toTop, count } from './guide.js';

export function setExplode(v) {
  state.explode = v;
  $('#explode').value = v * 100;
  $('#explode').style.setProperty('--p', v * 100 + '%');
  $('#explodeVal').textContent = Math.round(v * 100) + ' %';
  $('#explodeBtn').textContent = v > 0.5 ? 'Собрать' : 'Разобрать';
  targets();
  pose();
}
export function explodeTo(v) {
  live.exTween = { a: state.explode, b: v, t0: performance.now(), ms: calm ? 1 : 5000 * Math.abs(v - state.explode) + 300 };
}
export function select(id, focus) {
  live.exTween = null;
  state.sel = id;
  if (state.solo && state.solo !== id) state.solo = null;
  if (id) state.hidden.delete(id);
  targets();
  renderOver();
  updateDock();
  live.dirty = true;
  if (id) {
    toTop();
    if (focus) {
      live.userCam = false;
      refit(700);
    }
  }
}
const kv = (l) => `<dl class="kv">${l.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
export function renderOver() {
  const S = state.sel && byId[state.sel];
  if (S) {
    const st = STEPS.find((s) => (S.kf || []).some((k) => k[0] === s.id)) || STEPS.find((s) => (s.hl || []).includes(S.id));
    const inside = PARTS.filter((p) => p.host === S.id);
    panel.innerHTML = `<div class="detail"><button class="back" data-act="list">${IC.back}К списку</button><h2>${S.name}</h2>${S.fast ? `<p>${S.sub}.</p>` : ''}<p>${S.desc}</p><div class="actions">${st ? `<button class="btn btn-primary btn-s" data-step="${st.id}">Как снять: ${count(pathTo([st.id]).length, 'шаг', 'шага', 'шагов')}</button>` : ''}<button class="btn btn-secondary btn-s" data-act="solo">${state.solo === S.id ? 'Показать остальные' : 'Показать отдельно'}</button><button class="btn btn-secondary btn-s" data-act="hide">Скрыть</button></div>${kv(S.specs)}${inside.length ? `<div class="sec">На плате</div>${inside.map(row).join('')}` : ''}</div>`;
    return;
  }
  const tabs = [
      ['parts', 'Детали'],
      ['screws', 'Винты'],
      ['about', 'О машине'],
    ],
    F = PARTS.filter((p) => p.fast),
    free = F.filter((p) => !p.captive).reduce((a, p) => a + p.count, 0),
    cap = F.filter((p) => p.captive).reduce((a, p) => a + p.count, 0);
  let h = `<div class="tabs" role="tablist">${tabs.map(([id, t]) => `<button role="tab" id="t-${id}" data-tab="${id}" aria-selected="${state.tab === id}">${t}</button>`).join('')}</div>`;
  if (state.hidden.size)
    h += `<div class="bar"><span>Скрыто: ${state.hidden.size}</span><button data-act="showall">Показать все</button></div>`;
  if (state.tab === 'parts')
    h += GROUPS.map((g) => {
      const l = PARTS.filter((p) => p.cat === g);
      return l.length ? `<div class="sec">${g}</div>${l.map(row).join('')}` : '';
    }).join('');
  if (state.tab === 'screws') {
    h += `<p class="lead">Снимается ${free} винтов, ещё ${cap} невыпадающих остаются в деталях. Отдельно 4 ножки, в них свои винты. Для всего нужна одна отвёртка Torx T8.</p>`;
    const by = [
      ['T8 × 5,1 мм', 5.1],
      ['T8 × 7,3 мм', 7.3],
      ['T8 × 12,8 мм', 12.8],
      ['Невыпадающие', null],
    ];
    h += by
      .map(([t, L]) => {
        const l = F.filter((p) => p.len === L);
        return `<div class="sec">${t}: ${l.reduce((a, p) => a + p.count, 0)} шт.</div>${l.map((p) => `<div class="row" data-row="${p.id}"><button class="row-main" data-part="${p.id}"><span class="row-name">${p.name}</span><span class="row-sub">${p.sub}</span></button><span class="cnt">${p.count}</span></div>`).join('')}`;
      })
      .join('');
  }
  if (state.tab === 'about')
    h +=
      SPECS.map(([t, l]) => `<div class="sec">${t}</div>${kv(l).replace('class="kv"', 'class="kv" style="margin:0"')}`).join('') +
      `<div class="sec">Насколько это точно</div><p style="font-size:14px">Корпус, лицевая панель, планка, задняя панель и ножки построены по CAD-модели Valve. Внутренние детали расставлены по фото iFixit, возможны сдвиги на несколько миллиметров. Порядок шагов, винты и предупреждения взяты из гайдов iFixit.</p><div class="sec">Источники</div><ul class="src">${SOURCES.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join('')}</ul>`;
  panel.innerHTML = h;
}
function row(p) {
  const off = state.hidden.has(p.id);
  return `<div class="row ${off ? 'off' : ''}" data-row="${p.id}"><button class="row-main" data-part="${p.id}"><span class="row-name">${p.name}</span><span class="row-sub">${p.sub}</span></button><button class="eye" data-eye="${p.id}" aria-label="${off ? 'Показать' : 'Скрыть'}: ${p.name}" title="${off ? 'Показать' : 'Скрыть'}">${off ? IC.off : IC.eye}</button></div>`;
}
const FLOW_STEPS = [
  ['faceplate', 'Щель вокруг лицевой панели', 'Холодный воздух заходит по краю панели, сверху и с боков.'],
  ['housing', 'Окна в корпусе', 'За панелью стоят большие окна с сеткой, через них воздух попадает на рёбра.'],
  ['heatsink', 'Рёбра радиатора', 'Рёбра идут спереди назад. Воздух забирает тепло процессора и графики.'],
  ['psu', 'Блок питания', 'Отдельный поток заходит через прорези в днище и проходит сквозь блок питания.'],
  ['fan', 'Вентилятор', 'Стоит сзади и тянет оба потока на себя.'],
  ['backPanel', 'Задняя решётка', 'Горячий воздух выходит назад. Не закрывайте её.'],
];
export function renderFlow() {
  panel.innerHTML = `<div class="detail"><h2>Как идёт воздух</h2><p>Корпус показан прозрачным. Цвет деталей и стрелок означает температуру.</p><ol class="steps" style="margin-top:16px">${FLOW_STEPS.map(([id, t, d], i) => `<li><button data-flow="${id}" ${state.sel === id ? 'aria-current="true"' : ''} style="align-items:start"><span class="n">${i + 1}</span><span>${t}<span class="row-sub" style="display:block;font-weight:400">${d}</span></span></button></li>`).join('')}</ol><p class="note">Это схема, а не расчёт. Путь воздуха выведен из формы корпуса и фото разборов, температуры условные.</p></div>`;
}
