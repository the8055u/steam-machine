// лист для винтов: A4 в миллиметрах, места пронумерованы в порядке разборки
const NAME = {
  feet: 'Ножки',
  sInner: 'Внутренний блок',
  sPort: 'Нижняя планка',
  sRearCover: 'Крышка шлейфа LAN',
  sRear: 'Задние порты',
  sFan: 'Вентилятор',
  sFrontCover: 'Передние кабели',
  sHdmiCover: 'Крышка шлейфа HDMI',
  sSsd: 'SSD',
  sSsdBoard: 'Плата SSD',
  sPsu: 'Блок питания',
  sSd: 'Кардридер',
  sHdmi: 'Плата HDMI',
  sFront: 'Передняя плата',
};
export const comma = (n) => String(n).replace('.', ',');
// какие винты снимаются по маршруту и какие места они занимают
export function sheetGroups(base, steps, byId) {
  let n = 1;
  const out = [];
  base.forEach((id, i) => {
    const s = steps[id];
    for (const p of [...(id === 'feet' ? [byId.feet] : []), ...s.fast]) {
      if (p.captive) continue;
      const c = p.spin.length;
      out.push({ part: p.id, step: id, at: i + 1, name: NAME[p.id] || p.name, from: n, n: c, len: p.len || null });
      n += c;
    }
  });
  return out;
}
export const places = (g) =>
  g.n === 1
    ? `место\u00a0${g.from}`
    : g.n === 2
      ? `места\u00a0${g.from}\u00a0и\u00a0${g.from + 1}`
      : `места\u00a0${g.from}–\u2060${g.from + g.n - 1}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
// винт в натуральную величину, вид сбоку
const screwSide = (x, y, L) =>
  `<g fill="#3b3f45"><rect x="${x}" y="${y - 2}" width="1" height="4" rx=".4"/><rect x="${x + 1}" y="${y - 0.85}" width="${L}" height="1.7" rx=".3"/></g><g stroke="#fff" stroke-width=".22">${Array.from({ length: Math.floor(L / 0.7) }, (_, i) => `<path d="M${(x + 1.5 + i * 0.7).toFixed(2)} ${y - 0.9}l.3 1.8"/>`).join('')}</g>`;
export function sheetSVG(groups, { title = '', cur = null, done = [], stay = [], w } = {}) {
  const N = groups.length,
    total = groups.reduce((a, g) => a + g.n, 0),
    cols = N <= 3 ? Math.max(1, N) : N <= 4 ? 2 : N <= 8 ? 4 : 5,
    rows = Math.max(1, Math.ceil(N / cols));
  const X0 = 10,
    Y0 = 32,
    GW = 277,
    GH = 158,
    gap = 4,
    cw = Math.min(100, (GW - gap * (cols - 1)) / cols),
    ch = Math.min(78, (GH - gap * (rows - 1)) / rows),
    F = 'font-family="Helvetica, Arial, sans-serif"';
  let h = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 297 210" ${w || 'width="297mm" height="210mm"'} role="img" aria-label="Лист для винтов"><rect width="297" height="210" fill="#fff"/><g ${F} fill="#15171a">
    <text x="10" y="17" font-size="8.5" font-weight="700">Лист для винтов Steam Machine</text><text x="10" y="25" font-size="4.6" fill="#555">${esc(title)}</text>
    ${total ? `<text x="287" y="16" font-size="5.4" font-weight="700" text-anchor="end">Разборка: 1 → ${total}</text><text x="287" y="24" font-size="5.4" font-weight="700" text-anchor="end">Сборка: ${total} → 1</text>` : ''}`;
  groups.forEach((g, i) => {
    const x = X0 + (i % cols) * (cw + gap),
      y = Y0 + Math.floor(i / cols) * (ch + gap),
      on = g.part === cur,
      was = done.includes(g.part),
      R = g.part === 'feet' ? 8.6 : 6.6;
    h += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="3" fill="${on ? '#dce8ff' : '#fff'}" stroke="${on ? '#1f63e0' : '#a9adb3'}" stroke-width="${on ? 1.6 : 0.4}"/><text x="${x + 3.5}" y="${y + 7}" font-size="${Math.min(4.9, (cw - 7) / g.name.length / 0.63).toFixed(2)}" font-weight="700">${esc(g.name)}</text><text x="${x + 3.5}" y="${y + 12.6}" font-size="3.7" fill="#555">Шаг ${g.at} · ${g.len ? `T8 × ${comma(g.len)} мм` : 'винт внутри ножки'}</text>`;
    const pc = g.n === 4 ? 2 : g.n,
      pr = Math.ceil(g.n / pc),
      top = y + 15,
      bh = ch - 15 - (g.len ? 8 : 3),
      sx = Math.min(R * 2 + 5, (cw - 6) / pc),
      sy = Math.min(R * 2 + 1.6, bh / pr);
    for (let k = 0; k < g.n; k++) {
      const cx = x + cw / 2 + ((k % pc) - (pc - 1) / 2) * sx,
        cy = top + bh / 2 + (Math.floor(k / pc) - (pr - 1) / 2) * sy,
        r = Math.min(R, sy / 2 - 0.5);
      h += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${was ? '#cfd3d9' : '#fff'}" stroke="${on ? '#1f63e0' : '#15171a'}" stroke-width=".6" ${was ? '' : 'stroke-dasharray="1.6 1"'}/><text x="${cx}" y="${cy + 2.6}" font-size="7.2" font-weight="700" text-anchor="middle" ${on ? 'fill="#1f63e0"' : ''}>${g.from + k}</text>`;
    }
    if (g.len)
      h +=
        screwSide(x + 3.5, y + ch - 4.6, g.len) +
        `<text x="${x + 6.5 + g.len}" y="${y + ch - 3.4}" font-size="3.3" fill="#555">1 : 1</text>`;
  });
  return (
    h +
    `<text x="10" y="198" font-size="4" fill="#555">Кладите винт на место с его номером. Наклейте двусторонний скотч, чтобы винты не скатывались.</text>${stay.length ? `<text x="10" y="204" font-size="4" fill="#555">Остаются в деталях, на лист не кладутся: ${esc(stay.join(', '))}.</text>` : ''}</g></svg>`
  );
}
export const svgUrl = (s) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
export const drawSVG = (svg, W, H) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      g.drawImage(i, 0, 0, W, H);
      ok(c);
    };
    i.onerror = no;
    i.src = svgUrl(svg);
  });
// PDF из одной страницы A4: при печати в 100 % размеры на листе настоящие
export async function sheetPDF(svg) {
  const W = 2923,
    H = 2067,
    c = await drawSVG(svg, W, H),
    jpg = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.93))).arrayBuffer());
  const enc = new TextEncoder(),
    parts = [],
    at = [];
  let n = 0;
  const add = (x) => {
      const b = typeof x === 'string' ? enc.encode(x) : x;
      parts.push(b);
      n += b.length;
    },
    obj = (i, ...b) => {
      at[i] = n;
      add(`${i} 0 obj\n`);
      b.forEach(add);
      add('\nendobj\n');
    };
  const draw = 'q 841.89 0 0 595.28 0 0 cm /I Do Q';
  add('%PDF-1.4\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>');
  obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 841.89 595.28]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>');
  obj(
    4,
    `<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n`,
    jpg,
    '\nendstream',
  );
  obj(5, `<</Length ${draw.length}>>stream\n${draw}\nendstream`);
  const x = n;
  add(
    `xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((i) => String(at[i]).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`,
  );
  return new Blob(parts, { type: 'application/pdf' });
}
