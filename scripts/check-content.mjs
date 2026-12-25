// Проверяет src/content и src/photos: опечатки в id, порядок шагов, забытые поля. Запуск: npm run check
import fs from 'node:fs';
import { GROUPS, PARTS } from '../src/content/parts.js';
import { SECTIONS, STEPS } from '../src/content/steps.js';
import { TASKS, UNTOUCHED } from '../src/content/tasks.js';
import { DRIVER_SHAFT, TABLE, TOOLS } from '../src/content/tools.js';

const errors = [];
const fail = (where, text) => errors.push(`${where}: ${text}`);
const parts = new Set(PARTS.map((p) => p.id));
const order = new Map(STEPS.map((s, i) => [s.id, i]));
const checkPart = (where, id) => parts.has(id) || fail(where, `нет детали «${id}» в parts.js`);
const checkStep = (where, id) => order.has(id) || fail(where, `нет шага «${id}» в steps.js`);
const unique = (name, list) => list.forEach((id, i) => list.indexOf(id) !== i && fail(name, `id «${id}» повторяется`));

unique(
  'steps.js',
  STEPS.map((s) => s.id),
);
unique(
  'parts.js',
  PARTS.map((p) => p.id),
);
unique(
  'tasks.js',
  TASKS.flatMap((g) => g.tasks.map((t) => t.id)),
);

const FIELDS = new Set(
  'id section title assembleTitle needs table disassemblyOnly optional tools disassemble warn tip assemble assembleWarn ifixit pose show frame framePadding highlight ghost marks closeUp'.split(
    ' ',
  ),
);
const SIDES = ['+x', '-x', '+y', '-y', '+z', '-z'];
for (const s of STEPS) {
  const at = `шаг «${s.id}»`;
  for (const key of Object.keys(s)) if (!FIELDS.has(key)) fail(at, `неизвестное поле «${key}»`);
  if (!SECTIONS.includes(s.section)) fail(at, `нет раздела «${s.section}» в SECTIONS`);
  for (const key of ['title', 'disassemble', 'needs', 'pose', 'show']) if (!s[key]) fail(at, `не заполнено поле «${key}»`);
  if (!s.disassemblyOnly && !s.assembleTitle) fail(at, 'нет assembleTitle, заголовка для сборки');
  for (const id of s.needs ?? []) {
    checkStep(at, id);
    if (order.get(id) >= order.get(s.id)) fail(at, `needs: шаг «${id}» должен стоять в списке раньше`);
  }
  for (const id of [
    ...(s.show ?? []),
    ...(s.frame ?? []),
    ...(s.highlight ?? []),
    ...(s.ghost ?? []),
    ...(s.marks ?? []).map((m) => m.part),
  ])
    checkPart(at, id);
  if (s.pose && !(SIDES.includes(s.pose.up) && SIDES.includes(s.pose.front) && s.pose.up[1] !== s.pose.front[1]))
    fail(at, 'pose: up и front должны быть разными осями, например «+y» и «-z»');
  if (s.pose?.fixed) checkPart(at, s.pose.fixed);
  const screws = (s.highlight ?? []).some((id) => PARTS.find((p) => p.id === id)?.fast);
  if (!s.disassemblyOnly && !s.assemble && !screws) fail(at, 'нет assemble, текста для сборки');
  for (const t of s.tools ?? [])
    if (!TOOLS.some((tool) => tool.match?.test(t))) fail(at, `инструмент «${t}» не подходит ни к одному match в tools.js`);
}

for (const p of PARTS) {
  const at = `деталь «${p.id}»`;
  if (p.parent) checkPart(at, p.parent);
  if (p.host) checkPart(at, p.host);
  if (!p.fast && !GROUPS.includes(p.cat)) fail(at, `нет раздела «${p.cat}» в GROUPS`);
  if (p.fast && p.count !== p.pos.length) fail(at, `count = ${p.count}, а мест в pos: ${p.pos.length}`);
  for (const [step] of p.kf ?? []) checkStep(at, step);
}

for (const t of TASKS.flatMap((g) => g.tasks)) {
  const at = `задача «${t.id}»`;
  if (t.steps !== 'all') t.steps.forEach((id) => checkStep(at, id));
  t.parts.forEach((id) => checkPart(at, id));
  if (t.note) checkStep(at, t.note.step);
}
UNTOUCHED.forEach(([id]) => checkStep('UNTOUCHED', id));
[...TABLE.bigTableSteps, ...DRIVER_SHAFT.map((x) => x.step), ...TOOLS.map((t) => t.with)]
  .filter(Boolean)
  .forEach((id) => checkStep('tools.js', id));

const photos = new URL('../src/photos/', import.meta.url);
let count = 0;
for (const dir of fs.readdirSync(photos, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  if (!order.has(dir.name)) fail('src/photos', `папка «${dir.name}» не совпадает ни с одним шагом`);
  count += fs.readdirSync(new URL(`${dir.name}/`, photos)).filter((f) => /\.(webp|jpe?g|png|avif)$/.test(f)).length;
}

if (errors.length) {
  console.error(`Ошибок в содержании: ${errors.length}\n` + errors.map((e) => `  ${e}`).join('\n'));
  process.exit(1);
}
console.log(`Содержание в порядке. Шагов: ${STEPS.length}, деталей: ${PARTS.length}, фото: ${count}.`);
