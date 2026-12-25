// Панель справа с инструкцией текущего шага
import { SECTIONS, pathTo } from '../content/index.js';
import { panel, IC, byId, stepById, taskById, live } from './core.js';
import { state, seq, cur } from './motion.js';
import { count } from './guide.js';
import { planName } from './picker.js';
import { photoBlock, preload } from './photos.js';
import { fill, gearBlock, sheetHint, sheetFile } from './workspace.js';

export function renderGuide() {
  const s = cur(),
    off = state.dir > 0,
    list = off ? s.do : s.asm,
    warn = off ? s.warn : s.awarn,
    tip = off ? s.tip : null,
    keep = document.activeElement?.id;
  const tools = off || s.fast.length ? s.tool || [] : [],
    sc = s.fast
      .map(
        (p) =>
          `<span class="chip sc">${p.captive ? count(p.count, 'винт', 'винта', 'винтов') + ' T8, остаются на месте' : `${count(p.count, 'винт', 'винта', 'винтов')} ${p.size}`}</span>`,
      )
      .join('');
  const prev = stepById[seq()[state.idx - 1]],
    moved = !!prev && prev.up + '|' + prev.to !== s.up + '|' + s.to,
    n = s.hl?.reduce((a, id) => a + (byId[id].spin?.length || 0), 0);
  live.phN = 0;
  let sec = -1;
  const rows =
    seq()
      .map((id, i) => {
        const q = stepById[id],
          h = q.s !== sec ? `${sec >= 0 ? '</ol>' : ''}<div class="sec">${SECTIONS[(sec = q.s)]}</div><ol class="steps">` : '';
        return `${h}<li><button data-go="${i}" class="${i < state.idx ? 'done' : ''}" ${i === state.idx ? 'aria-current="step"' : ''}><span class="n">${i < state.idx ? IC.check : i + 1}</span><span>${off ? q.t : q.at}</span></button></li>`;
      })
      .join('') + '</ol>';
  const forT = state.picks.filter((id) => pathTo(taskById[id].to).includes(s.id)),
    why = state.picks.length > 1 && forT.length && forT.length < state.picks.length ? forT.map((id) => taskById[id].n).join(', ') : '',
    notes = off
      ? state.picks
          .map((id) => taskById[id].note)
          .filter((x) => x && x[0] === s.id)
          .map((x) => x[1])
      : [];
  panel.innerHTML = `<div class="pick"><div class="plan"><span><b>${planName()}</b><small>${count(seq().length, 'шаг', 'шага', 'шагов')}</small></span><button id="editPlan" class="btn btn-secondary btn-s" data-act="edit">Изменить</button></div>
    <div class="dir" role="group" aria-label="Направление"><button id="dirOff" data-dir="1" aria-pressed="${off}">Разборка</button><button id="dirOn" data-dir="-1" aria-pressed="${!off}">Сборка</button></div></div>
    <section class="step" aria-live="polite"><div class="where">${SECTIONS[s.s]}${s.opt ? '<span class="opt">По желанию</span>' : ''}</div><h2>${off ? s.t : s.at}</h2><div class="lie ${moved ? 'new' : ''}">${IC.turn}<span>${moved ? '<b>Переверните</b>' : ''}${s.lie[0].toUpperCase() + s.lie.slice(1)}</span></div>${why ? `<div class="why">Нужно для: ${why}</div>` : ''}
    ${tools.length || sc || n ? `<div class="need">${tools.map((t) => `<span class="chip">${t}</span>`).join('')}${sc}${n ? `<span class="chip sc">${off ? IC.ccw + 'Против часовой стрелки' : IC.cw + 'По часовой стрелке'}</span>` : ''}</div>` : ''}
    <ol class="do ${list.length < 2 ? 'one' : ''}">${list.map((t) => `<li>${s.desk ? fill(t) : t}</li>`).join('')}</ol>${s.id === 'tools' ? gearBlock() : sheetHint(s)}
    ${notes.map((t) => `<div class="box note-now">${t}</div>`).join('')}${warn ? `<div class="box warn"><b>Осторожно</b>${warn}</div>` : ''}${tip ? `<div class="box">${tip}</div>` : ''}
    ${photoBlock(s)}</section>
    <section class="all"><h3>Все шаги</h3>${rows}</section>`;
  if (keep) document.getElementById(keep)?.focus({ preventScroll: true });
  if (panel.querySelector('[data-pdf]')) sheetFile();
  const nx = seq()[state.idx + 1];
  if (nx) preload(nx);
}
