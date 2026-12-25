// Собирает содержание для приложения: переводит понятные поля из steps.js и tasks.js в короткие внутренние
// и вычисляет то, что можно вычислить. Тексты здесь править не нужно, они в соседних файлах.
import { GROUPS, PARTS } from './parts.js';
import { SECTIONS, STEPS as RAW_STEPS } from './steps.js';
import { TASKS as RAW_TASKS } from './tasks.js';
export { GROUPS, PARTS, SECTIONS };
export { UNTOUCHED } from './tasks.js';
export { SPECS, SOURCES } from './about.js';
export { TOOLS, TABLE, DRIVER_SHAFT } from './tools.js';

const mm = (n) => String(n).replace('.', ',');
const plural = (n, one, few, many) => {
  const a = n % 10,
    b = n % 100;
  if (a === 1 && b !== 11) return one;
  return a > 1 && a < 5 && (b < 10 || b > 20) ? few : many;
};

// винты
for (const p of PARTS) {
  if (!p.fast) continue;
  const size = p.len ? `T8 × ${mm(p.len)} мм` : 'T8, невыпадающие';
  p.cat = 'Винты';
  p.size = size;
  p.anchor = p.pos[0];
  p.desc = p.captive
    ? 'Эти винты полностью не выкручиваются: ослабьте их, пока не перестанут держать.'
    : 'Обычный винт под Torx T8. Складывайте винты по группам: длины разные, и перепутать их легко.';
  p.specs = [
    ['Количество', String(p.count)],
    ['Размер', size],
    ['Где', p.sub],
  ];
}

// подпись положения: сторона вверх и сторона к вам
const SHELL_SECTIONS = ['Подготовка', 'Корпус', 'Детали корпуса'];
const SHELL_UP = {
  '+y': 'стоит как обычно',
  '-y': 'дном вверх',
  '-z': 'лицевой стороной вниз',
  '+z': 'лицевой стороной вверх',
  '+x': 'на левом боку',
};
const SHELL_FRONT = {
  '+z': 'лицевой стороной к вам',
  '-z': 'задней стороной к вам',
  '-y': 'дном к вам',
  '+y': 'верхом к вам',
  '-x': 'левым боком к вам',
};
const BLOCK_UP = { '+y': 'радиатором вверх', '-y': 'радиатором вниз', '+z': 'передними портами вверх', '+x': 'на левом боку' };
const BLOCK_FRONT = { '+z': 'передними портами к вам', '-z': 'вентилятором к вам', '+y': 'радиатором к вам', '-x': 'левым боком к вам' };
function poseText(section, { up, front, text }) {
  if (text) return text;
  if (SHELL_SECTIONS.includes(section)) return `${SHELL_UP[up]}, ${SHELL_FRONT[front]}`;
  if (section === 'Память и материнская плата' && up === '-y') return 'платой вверх, радиатором вниз';
  if (section === 'Платы на блоке питания') return `блок питания дном вверх, ${BLOCK_FRONT[front]}`;
  return `${BLOCK_UP[up]}, ${BLOCK_FRONT[front]}`;
}

const axis = (k) => ['x', 'y', 'z'].map((a) => (a === k[1] ? (k[0] === '+' ? 1 : -1) : 0));
const rad = (deg) => (deg * Math.PI) / 180;

export const STEPS = RAW_STEPS.map((r) => {
  const { pose } = r,
    a = rad(pose.turn),
    e = rad(pose.height);
  const fast = PARTS.filter((p) => p.fast && r.highlight?.includes(p.id));
  const step = {
    id: r.id,
    s: SECTIONS.indexOf(r.section),
    t: r.title,
    at: r.assembleTitle,
    do: r.disassemble,
    asm: r.assemble,
    warn: r.warn,
    awarn: r.assembleWarn,
    tip: r.tip,
    tool: r.tools,
    url: r.ifixit,
    desk: r.table,
    only: r.disassemblyOnly,
    opt: r.optional,
    up: axis(pose.up),
    to: axis(pose.front),
    fix: pose.fixed,
    tilt: pose.tilt || 0,
    lie: poseText(r.section, pose),
    v: [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)],
    f: r.show,
    r: r.frame,
    fpad: r.framePadding,
    hl: r.highlight,
    gh: r.ghost,
    m: r.marks?.map((m) => [m.part, m.at, m.label]),
    near: r.closeUp && { b: [...r.closeUp.at, r.closeUp.radius], v: r.closeUp.from, t: r.closeUp.until },
    fast,
  };
  step.asm ||= fast.map((p) => `Вкрутите ${p.count} ${plural(p.count, 'винт', 'винта', 'винтов')} T8 × ${mm(p.len)} мм.`);
  return step;
});

// что обязательно снять до каждого шага
export const NEED = Object.fromEntries(RAW_STEPS.map((s) => [s.id, s.needs]));
export const FULL = STEPS.filter((s) => !s.only).map((s) => s.id);
// самый короткий маршрут до нужных шагов
export const pathTo = (targets) => {
  const got = new Set();
  const add = (id) => {
    if (!got.has(id)) {
      got.add(id);
      NEED[id].forEach(add);
    }
  };
  targets.forEach(add);
  return STEPS.map((s) => s.id).filter((id) => got.has(id));
};

export const TASKS = RAW_TASKS.map((g) => [
  g.title,
  g.tasks.map((t) => ({
    id: t.id,
    t: t.title,
    n: t.short,
    d: t.description,
    p: t.parts,
    to: t.steps === 'all' ? FULL : t.steps,
    note: t.note && [t.note.step, t.note.text],
  })),
]);
