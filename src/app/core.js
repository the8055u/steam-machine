// Общее для всех модулей: элементы страницы, значки, быстрый доступ к деталям и шагам по id
import { PARTS, STEPS, TASKS } from '../content/index.js';

export const $ = (s) => document.querySelector(s),
  clamp01 = (v) => Math.min(1, Math.max(0, v)),
  ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const viewer = $('#viewer'),
  panel = $('#panel'),
  tagsEl = $('#tags'),
  leads = $('#leads');
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
  phone = matchMedia('(max-width: 900px)');
export const IC = {
  turn: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 3 20 7.500v9L12 21l-8-4.500v-9L12 3Z"/><path d="M12 12v9M12 12 4 7.500M12 12l8-4.500"/></svg>',
  ccw: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 12a8 8 0 1 0 2.300-5.600"/><path d="M4 4v5h5"/></svg>',
  cw: '<svg viewBox="0 0 24 24" class="ic"><path d="M20 12a8 8 0 1 1-2.300-5.600"/><path d="M20 4v5h-5"/></svg>',
  check: '<svg viewBox="0 0 24 24" class="ic"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  back: '<svg viewBox="0 0 24 24" class="ic"><path d="m15 5-7 7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" class="ic"><path d="m6 9 6 6 6-6"/></svg>',
  eye: '<svg viewBox="0 0 24 24" class="ic"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  off: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 4l16 16M10 5.2A10 10 0 0 1 12 5c6.400 0 10 7 10 7a17 17 0 0 1-3.300 4M6.200 6.700A16.500 16.500 0 0 0 2 12s3.600 7 10 7a10 10 0 0 0 4.200-.900"/></svg>',
};
export const byId = Object.fromEntries(PARTS.map((p) => [p.id, p])),
  stepById = Object.fromEntries(STEPS.map((s) => [s.id, s]));
export const ALL = TASKS.flatMap((g) => g[1]),
  taskById = Object.fromEntries(ALL.map((t) => [t.id, t]));
export const SHELL = new Set(['housing', 'faceplate', 'portCover', 'backPanel', 'feet', 'button', 'sBack']);

// то, что меняют сразу несколько модулей
export const live = {
  rigTween: null,
  hintAt: 0,
  userCam: false,
  wasNear: false,
  fitR: 0,
  play: null,
  phN: 0,
  exTween: null,
  dirty: true,
};
