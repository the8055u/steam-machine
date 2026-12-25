// Фото шага и просмотр крупно
import { $, panel, live } from './core.js';
import { state, cur } from './motion.js';

// каждая картинка из src/photos/<id шага>/ попадает в свой шаг, по алфавиту
const files = import.meta.glob('../photos/*/*.{webp,jpg,jpeg,png,avif}', { eager: true, query: '?url', import: 'default' });
const byStep = {};
for (const path of Object.keys(files).sort()) (byStep[path.split('/').at(-2)] ||= []).push(files[path]);
const ofStep = (id) => byStep[id] || [];
// первое фото следующего шага загружаем заранее
export const preload = (id) => {
  const url = ofStep(id)[0];
  if (url) new Image().src = url;
};
export function photoBlock(s) {
  const l = ofStep(s.id);
  if (!l.length) return '';
  const t = state.dir > 0 ? s.t : s.at;
  return `<figure class="photo"><button class="shot" data-zoom aria-label="Открыть фото крупно"><img id="shot" src="${l[0]}" width="800" height="600" alt="Фото шага: ${t}"></button>
    ${l.length > 1 ? `<div class="thumbs">${l.map((url, i) => `<button data-ph="${i}" aria-pressed="${!i}" aria-label="Фото ${i + 1} из ${l.length}"><img src="${url}" width="80" height="60" alt=""></button>`).join('')}</div>` : ''}
    <figcaption><a class="link" href="${s.url}" target="_blank" rel="noopener">Этот шаг на iFixit</a><span>Фото: iFixit, CC BY-NC-SA</span></figcaption></figure>`;
}
export function showPhoto(n) {
  const l = ofStep(cur().id);
  live.phN = (n + l.length) % l.length;
  const i = $('#shot');
  if (i) i.src = l[live.phN];
  panel.querySelectorAll('[data-ph]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.ph === live.phN));
  $('#zoomImg').src = l[live.phN];
  $('#zoomN').textContent = `${live.phN + 1} из ${l.length}`;
  $('#zoom').classList.toggle('single', l.length < 2);
}
$('#zoom').onclick = (e) => {
  const b = e.target.closest('button');
  if (b?.dataset.z) showPhoto(live.phN + +b.dataset.z);
  else if (!e.target.closest('img')) $('#zoom').close();
};
$('#zoom').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') showPhoto(live.phN + 1);
  if (e.key === 'ArrowLeft') showPhoto(live.phN - 1);
  e.stopPropagation();
});
