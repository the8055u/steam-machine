// стол в том же масштабе, что и приставка: 1 единица = 1 см
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeCtx, canvasTex, V } from './shapes.js';

const lcg = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647,
  clamp01 = (v) => Math.min(1, Math.max(0, v)),
  ss = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
export const TOP = -8; // столешница; приставка стоит на салфетке толщиной 2 мм
const starShape = (A, B) =>
  new THREE.Shape(
    Array.from({ length: 72 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2,
        r = (A + B) / 4 + ((A - B) / 4) * Math.cos(a * 6);
      return new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
    }),
  );
// тело вдоль пути с меняющимся сечением [ширина, высота]; k: 2 = эллипс, больше = ближе к прямоугольнику
function sweep(pts, size, k = 4, n = 20) {
  const cv = new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal'),
    M = 60,
    pos = [],
    idx = [],
    X = new THREE.Vector3(1, 0, 0),
    t = new THREE.Vector3(),
    up = new THREE.Vector3(),
    sd = new THREE.Vector3(),
    p = new THREE.Vector3();
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + V(pts[i]).distanceTo(V(pts[i - 1])));
  for (let i = 0; i <= M; i++) {
    const s = (i / M) * L.at(-1);
    let j = 0;
    while (j < L.length - 2 && s > L[j + 1]) j++;
    const f = (s - L[j]) / (L[j + 1] - L[j]),
      w = size[j][0] + (size[j + 1][0] - size[j][0]) * f,
      h = size[j][1] + (size[j + 1][1] - size[j][1]) * f;
    cv.getPoint((j + f) / (pts.length - 1), p);
    cv.getTangent((j + f) / (pts.length - 1), t);
    up.crossVectors(t, X).normalize();
    if (up.y < 0) up.negate();
    sd.crossVectors(up, t).normalize();
    for (let a = 0; a < n; a++) {
      const c = Math.cos((a / n) * Math.PI * 2),
        d = Math.sin((a / n) * Math.PI * 2),
        e = 2 / k;
      const x = (Math.sign(c) * Math.abs(c) ** e * w) / 2,
        y = (Math.sign(d) * Math.abs(d) ** e * h) / 2;
      pos.push(p.x + sd.x * x + up.x * y, p.y + sd.y * x + up.y * y, p.z + sd.z * x + up.z * y);
    }
    if (i)
      for (let a = 0; a < n; a++) {
        const b = (a + 1) % n,
          q = (i - 1) * n,
          r = i * n;
        idx.push(q + a, r + a, q + b, q + b, r + a, r + b);
      }
  }
  for (const o of [0, M * n]) for (let a = 1; a < n - 1; a++) idx.push(o, o + a, o + a + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const label = (w, h, bg, fg, rows) =>
  canvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [t, s, y, b] of rows) {
      g.font = `${b || 700} ${s}px Helvetica, Arial, sans-serif`;
      g.fillText(t, w / 2, y * h);
    }
  });

/* ---------- инструменты ---------- */
// каждый лежит рабочим концом от себя (−z), дно на y = 0. size: [ширина, глубина] места на столе
const GEAR = {
  driver(c, o) {
    const y = 0.72,
      H = 10.4,
      S = o.shaft,
      z0 = (H + S) / 2,
      dark = c.own({ color: 0x23262b, metalness: 0.55, roughness: 0.42 }),
      steel = c.own({ color: 0xa9adb2, metalness: 0.85, roughness: 0.28 }),
      blue = c.own({ color: 0x1f63e0, metalness: 0.4, roughness: 0.4 });
    const knurl = new THREE.Shape(
      Array.from({ length: 160 }, (_, i) => {
        const a = (i / 160) * Math.PI * 2,
          r = 0.655 + 0.035 * Math.cos(a * 20);
        return new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
      }),
    );
    const lathe = (pts, mat, z) => {
      const m = c.mesh(
        new THREE.LatheGeometry(
          pts.map((p) => new THREE.Vector2(...p)),
          48,
        ),
        mat,
        0,
        y,
        z,
      );
      m.rotation.x = -Math.PI / 2;
      return m;
    };
    lathe(
      [
        [0, 0],
        [0.6, 0],
        [0.68, 0.08],
        [0.68, 0.7],
        [0.5, 0.8],
        [0.5, 0.95],
      ],
      dark,
      z0,
    );
    lathe(
      [
        [0.52, 0],
        [0.6, 0.02],
        [0.6, 0.2],
        [0.52, 0.22],
      ],
      blue,
      z0 - 0.78,
    ); // вращающаяся пятка
    const k = c.mesh(
      new THREE.ExtrudeGeometry(knurl, { depth: 6.2, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 2 }),
      dark,
      0,
      y,
      z0 - 7.3,
    );
    k.name = 'grip';
    lathe(
      [
        [0.66, 0],
        [0.66, 0.25],
        [0.5, 0.7],
        [0.46, 1.6],
        [0.52, 2.1],
        [0.52, 2.6],
        [0.42, 2.9],
        [0.24, 3.05],
        [0, 3.05],
      ],
      dark,
      z0 - 7.25,
    );
    const tip = z0 - H - S;
    c.cyl(0.2, S - 1.2 + 0.3, steel, 0, y, tip + 1.2 + (S - 0.9) / 2, 'z', 6);
    lathe(
      [
        [0.2, 0],
        [0.2, 0.12],
        [0.13, 0.72],
        [0.125, 0.8],
        [0, 0.8],
      ],
      steel,
      tip + 1.25,
    );
    const star = c.mesh(
      new THREE.ExtrudeGeometry(starShape(0.24, 0.176), {
        depth: 0.48,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.02,
        bevelSegments: 2,
        curveSegments: 4,
      }),
      steel,
      0,
      y,
      tip + 0.02,
    );
    star.name = 'star';
    return {
      size: [2.4, H + S],
      tip: [0, y, tip],
      dims: [
        [[-1.5, 0.1, tip], [-1.5, 0.1, tip + S], `стержень ${S * 10} мм`],
        [[-1.5, 0.1, z0 - H], [-1.5, 0.1, z0], 'ручка 104 мм'],
        [[-0.7, 1.6, z0 - 4], [0.7, 1.6, z0 - 4], 'Ø 14 мм'],
      ],
      tipDims: [
        [[-0.12, y + 0.2, tip], [0.12, y + 0.2, tip], '2,4 мм'],
        [[0.34, y, tip], [0.34, y, tip + 0.5], '5 мм'],
      ],
      view: [0.35, 1, 0.55],
    };
  },
  spudger(c) {
    c.mesh(
      sweep(
        [
          [0, 0.1, 7.5],
          [0, 0.16, 6.6],
          [0, 0.32, 5],
          [0, 0.33, 0],
          [0, 0.33, -4.5],
          [0, 0.2, -6.6],
          [0, 0.1, -7.5],
        ],
        [
          [1.05, 0.08],
          [1.05, 0.22],
          [1, 0.62],
          [0.85, 0.64],
          [0.85, 0.6],
          [0.38, 0.34],
          [0.1, 0.1],
        ],
        3.4,
      ),
      c.own({ color: 0x161618, roughness: 0.62 }),
    );
    return {
      size: [2.4, 15],
      dims: [[[-1, 0.1, -7.5], [-1, 0.1, 7.5], '150 мм']],
      notes: [
        ['острый конец', [0, 0.2, -7.2]],
        ['плоский конец', [0, 0.2, 7.1]],
      ],
      view: [0.4, 1, 0.5],
    };
  },
  tweezers(c) {
    const m = c.own({ color: 0x2b2d31, metalness: 0.5, roughness: 0.45 }),
      st = c.own({ color: 0x9a9ea3, metalness: 0.85, roughness: 0.32 });
    for (const s of [-1, 1]) {
      c.mesh(
        sweep(
          [
            [s * 0.07, 0.5, 6],
            [s * 0.24, 0.5, 4],
            [s * 0.52, 0.5, 0.5],
            [s * 0.45, 0.5, -3],
            [s * 0.3, 0.52, -4.2],
          ],
          [
            [0.13, 0.8],
            [0.13, 1],
            [0.14, 0.95],
            [0.13, 0.6],
            [0.12, 0.4],
          ],
          6,
        ),
        m,
      );
      c.mesh(
        sweep(
          [
            [s * 0.32, 0.52, -4.1],
            [s * 0.24, 0.75, -4.7],
            [s * 0.16, 1.35, -5.4],
            [s * 0.08, 1.95, -6],
          ],
          [
            [0.125, 0.4],
            [0.12, 0.32],
            [0.09, 0.2],
            [0.05, 0.07],
          ],
          6,
        ),
        st,
      );
    }
    c.box(0.3, 0.8, 0.5, m, 0, 0.5, 5.95);
    return {
      size: [2.6, 12.4],
      dims: [[[-1.2, 0.1, -6], [-1.2, 0.1, 6.2], '120 мм']],
      notes: [['изогнутые кончики', [0, 1.9, -6]]],
      view: [0.8, 0.8, 0.4],
    };
  },
  heat(c) {
    const b = c.own({ color: 0x34373d, roughness: 0.5 }),
      d = c.own({ color: 0x17181b, roughness: 0.55 }),
      y = 4;
    const lathe = (pts, mat) => {
      const m = c.mesh(
        new THREE.LatheGeometry(
          pts.map((p) => new THREE.Vector2(...p)),
          48,
        ),
        mat,
        0,
        y,
        0,
      );
      m.rotation.z = Math.PI / 2;
      return m;
    }; // ось вдоль x, сопло слева
    lathe(
      [
        [0, -7],
        [2.6, -7],
        [3.5, -6.4],
        [3.9, -4],
        [3.8, 0],
        [3, 5],
        [2.7, 7],
        [2.45, 7.05],
      ],
      b,
    );
    lathe(
      [
        [2.6, 6.6],
        [2.75, 6.8],
        [2.55, 9],
        [1.9, 9.6],
        [0, 9.55],
      ],
      d,
    );
    lathe(
      [
        [2.72, 5.7],
        [3, 5.75],
        [2.85, 6.4],
        [2.65, 6.45],
      ],
      c.own({ color: 0x1f63e0, roughness: 0.4 }),
    );
    for (let i = 0; i < 9; i++) c.box(0.06, 0.22, 5 - Math.abs(i - 4) * 0.55, d, 7.02, y - 2 + i * 0.5, 0);
    c.mesh(
      sweep(
        [
          [2, 3.4, 2],
          [2.3, 2.5, 6],
          [2.8, 1.5, 12.5],
          [2.9, 1.45, 13.4],
        ],
        [
          [3.4, 3.8],
          [3.2, 3.2],
          [2.8, 2.8],
          [2.2, 2.2],
        ],
        3,
      ),
      b,
    );
    c.box(1, 0.3, 2, d, 2.35, 4.05, 6.6);
    c.mesh(
      sweep(
        [
          [2.9, 1.4, 13.2],
          [3.1, 0.5, 15],
          [1, 0.32, 17],
          [-4, 0.32, 16.6],
          [-7, 0.32, 14],
        ],
        [
          [0.6, 0.6],
          [0.55, 0.55],
          [0.5, 0.5],
          [0.5, 0.5],
          [0.5, 0.5],
        ],
        2,
        10,
      ),
      d,
    );
    return { size: [18, 22], cz: 5, dims: [], notes: [['тёплый режим, не горячий', [2.4, 4.4, 6.6]]], view: [-0.3, 0.9, 0.9] };
  },
  ipa(c) {
    const w = c.own({ color: 0xc9d3dc, roughness: 0.3 }),
      lathe = (pts, m) =>
        c.mesh(
          new THREE.LatheGeometry(
            pts.map((p) => new THREE.Vector2(...p)),
            48,
          ),
          m,
          0,
          0,
          0,
        );
    lathe(
      [
        [0, 0],
        [2.1, 0],
        [2.3, 0.25],
        [2.3, 8],
        [1.9, 9],
        [1, 9.6],
        [1, 10],
      ],
      w,
    );
    lathe(
      [
        [1.15, 9.7],
        [1.15, 11.2],
        [0.5, 11.5],
        [0.35, 12.6],
        [0, 12.7],
      ],
      c.own({ color: 0x1b4fc0, roughness: 0.45 }),
    );
    const g = new THREE.CylinderGeometry(2.33, 2.33, 5.4, 48, 1, true, -1.25, 2.5);
    c.mesh(
      g,
      c.own({
        map: label(700, 640, '#e9edf2', '#17335f', [
          ['IPA', 210, 0.28],
          ['90 %+', 130, 0.58],
          ['изопропиловый спирт', 58, 0.83, 500],
        ]),
        roughness: 0.6,
      }),
      0,
      4.6,
      0,
    );
    return { size: [5, 5], dims: [], notes: [['от 90 %', [0, 5, 2.3]]], view: [0.15, 0.45, 1] };
  },
  swabs(c) {
    const w = c.own({ color: 0xd9dadb, roughness: 0.95 }),
      s = c.own({ color: 0xb9c6d8, roughness: 0.5 });
    [-1.3, -0.55, 0.15, 0.9, 1.5].forEach((x, i) => {
      const g = new THREE.Group();
      g.position.set(x, 0.2, (i % 2) * 0.3);
      g.rotation.y = (i - 2) * 0.06;
      c.g.add(g);
      c.cyl(0.11, 7.4, s, 0, 0, 0, 'z', 10, g);
      for (const z of [-3.5, 3.5]) {
        const m = c.mesh(new THREE.SphereGeometry(0.24, 14, 10), w, 0, 0, z, g);
        m.scale.z = 2.4;
      }
    });
    return { size: [4.4, 8.5], dims: [[[-2.4, 0.1, -4], [-2.4, 0.1, 4], '75 мм']], view: [0.3, 1, 0.5] };
  },
  brush(c) {
    c.mesh(
      sweep(
        [
          [0, 0.4, 8],
          [0, 0.4, 4],
          [0, 0.42, 0],
          [0, 0.45, -2.5],
        ],
        [
          [1, 0.5],
          [1.3, 0.7],
          [1, 0.6],
          [2, 0.65],
        ],
        3,
      ),
      c.own({ color: 0x1d1e21, roughness: 0.55 }),
    );
    c.box(2.2, 0.75, 1.2, c.own({ color: 0x9a9ea3, metalness: 0.8, roughness: 0.35 }), 0, 0.45, -3);
    const r = lcg(9),
      h = c.own({ color: 0xa88f6d, roughness: 0.9 });
    for (let i = 0; i < 90; i++) {
      const x = ((i % 18) - 8.5) * 0.118,
        y = 0.25 + Math.floor(i / 18) * 0.1;
      const b = c.cyl(0.045, 3, h, x * 1.08, y, -5, 'z', 5);
      b.rotation.y = 0;
      b.rotation.z = -x * 0.08;
      b.position.z -= r() * 0.12;
    }
    return { size: [3, 16], dims: [], notes: [['мягкая щетина', [0, 0.6, -6]]], view: [0.4, 1, 0.5] };
  },
  blower(c) {
    const y = 2.6,
      lathe = (pts, m) => {
        const o = c.mesh(
          new THREE.LatheGeometry(
            pts.map((p) => new THREE.Vector2(...p)),
            48,
          ),
          m,
          0,
          y,
          0,
        );
        o.rotation.x = -Math.PI / 2;
      };
    lathe(
      [
        [0, -5],
        [1.2, -4.8],
        [2.3, -3.4],
        [2.6, -1.4],
        [2.35, 0.8],
        [1.4, 2.4],
        [0.8, 3],
        [0.75, 3.6],
      ],
      c.own({ color: 0x1c1d20, roughness: 0.75 }),
    );
    lathe(
      [
        [0.62, 3.4],
        [0.55, 3.9],
        [0.24, 8.4],
        [0.15, 8.5],
        [0, 8.4],
      ],
      c.own({ color: 0xa3231f, roughness: 0.4 }),
    );
    return { size: [6, 14], dims: [], view: [0.6, 0.8, 0.5] };
  },
  cloth(c) {
    const t = canvasTex(256, 256, (g) => {
      const r = lcg(5);
      g.fillStyle = '#4b6fae';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)';
        g.fillRect(r() * 256, r() * 256, 2, 2);
      }
    });
    const m = c.own({ map: t, roughness: 0.97 });
    c.mesh(new RoundedBoxGeometry(13, 0.35, 13, 3, 0.15), m, 0, 0.18, 0);
    c.mesh(new RoundedBoxGeometry(13, 0.3, 6.5, 3, 0.14), m, 0.1, 0.48, 3.2);
    return { size: [13, 13], dims: [], view: [0.3, 1, 0.6] };
  },
  paste(c) {
    const y = 0.62,
      lathe = (pts, m) => {
        const o = c.mesh(
          new THREE.LatheGeometry(
            pts.map((p) => new THREE.Vector2(...p)),
            32,
          ),
          m,
          0,
          y,
          0,
        );
        o.rotation.x = -Math.PI / 2;
      };
    lathe(
      [
        [0, -3],
        [0.56, -3],
        [0.56, 3],
        [0.2, 3.4],
        [0.14, 4.2],
        [0, 4.2],
      ],
      c.own({ color: 0x8d9298, roughness: 0.35 }),
    );
    lathe(
      [
        [0.3, -5.6],
        [0.3, -3],
      ],
      c.own({ color: 0xc9cbce, roughness: 0.5 }),
    );
    lathe(
      [
        [0, -5.9],
        [0.75, -5.9],
        [0.75, -5.6],
        [0, -5.6],
      ],
      c.own({ color: 0xc9cbce, roughness: 0.5 }),
    );
    lathe(
      [
        [1, -3.1],
        [1, -2.9],
        [0, -2.9],
      ],
      c.own({ color: 0xc9cbce, roughness: 0.5 }),
    );
    const p = c.plane(
      3.8,
      0.95,
      c.own({ map: label(760, 190, '#20242b', '#e8eaee', [['ТЕРМОПАСТА', 104, 0.52]]), roughness: 0.6 }),
      0,
      y + 0.57,
      0,
      'y',
    );
    p.rotation.z = Math.PI / 2;
    return { size: [2.4, 10.5], dims: [], view: [0.7, 1, 0.4] };
  },
  putty(c) {
    const l = (pts, m) =>
      c.mesh(
        new THREE.LatheGeometry(
          pts.map((p) => new THREE.Vector2(...p)),
          48,
        ),
        m,
        0,
        0,
        0,
      );
    l(
      [
        [0, 0],
        [2, 0],
        [2.1, 0.1],
        [2.1, 1.3],
      ],
      c.own({ color: 0xb9bdc3, roughness: 0.4 }),
    );
    l(
      [
        [2.25, 0.9],
        [2.25, 1.8],
        [2.1, 1.95],
        [0, 1.95],
      ],
      c.own({ color: 0x22262c, roughness: 0.5 }),
    );
    const p = c.mesh(
      new THREE.CircleGeometry(1.85, 40),
      c.own({
        map: label(400, 400, '#22262c', '#efb7a4', [
          ['ТЕРМО', 82, 0.42],
          ['ПУТТИ', 82, 0.62],
        ]),
        roughness: 0.6,
      }),
      0,
      1.96,
      0,
    );
    p.rotation.x = -Math.PI / 2;
    return { size: [4.8, 4.8], dims: [], view: [0.2, 1, 0.6] };
  },
  mug(c) {
    const w = c.own({ color: 0xb8492f, roughness: 0.35, side: THREE.DoubleSide });
    c.mesh(
      new THREE.LatheGeometry(
        [
          [0, 0],
          [3.6, 0],
          [4, 0.4],
          [4.1, 9.2],
          [3.95, 9.4],
          [3.8, 9.2],
          [3.7, 0.8],
          [0, 0.7],
        ].map((p) => new THREE.Vector2(...p)),
        48,
      ),
      w,
    );
    const h = c.mesh(new THREE.TorusGeometry(2.5, 0.5, 12, 32, Math.PI * 1.15), w, 4, 4.8, 0);
    h.rotation.z = -Math.PI * 0.575;
    c.cyl(3.78, 0.1, c.own({ color: 0x2a1408, roughness: 0.15 }), 0, 7.8, 0, 'y', 40);
    return { size: [11, 8.4], dims: [], view: [0.3, 0.6, 1] };
  },
  cookie(c) {
    const r = lcg(21),
      s = new THREE.Shape();
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      let q = 3.6 + 0.1 * Math.sin(a * 7);
      if (a > 0.3 && a < 1.35) q -= 1.3 * Math.sin(((a - 0.3) / 1.05) * Math.PI) + 0.15 * Math.sin(a * 30);
      s.lineTo(q * Math.cos(a), q * Math.sin(a));
    }
    const m = c.mesh(
      new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 3 }),
      c.own({ color: 0xa8743f, roughness: 0.95 }),
      0,
      0.2,
      0,
    );
    m.rotation.x = -Math.PI / 2;
    const k = c.own({ color: 0x2b170c, roughness: 0.6 });
    for (let i = 0; i < 12; i++) {
      const a = 1.6 + r() * 4.6,
        q = r() * 2.8;
      const o = c.mesh(new THREE.DodecahedronGeometry(0.3 + r() * 0.15), k, q * Math.cos(a), 1, -q * Math.sin(a));
      o.scale.y = 0.5;
    }
    return { size: [7.6, 7.6], dims: [], view: [0.2, 1, 0.6] };
  },
};

export function makeDesk() {
  const root = new THREE.Group(),
    part = { id: 'desk', group: root },
    c = makeCtx(part);
  root.visible = false;
  let items = {},
    L = null,
    key = '';
  const wood = canvasTex(1024, 512, (g) => {
    const r = lcg(77);
    g.fillStyle = '#8b6a4a';
    g.fillRect(0, 0, 1024, 512);
    for (let k = 0; k < 6; k++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,225,190' : '50,28,10'},${0.03 + r() * 0.05})`;
      g.fillRect(0, k * 86, 1024, 86);
      g.fillStyle = 'rgba(40,22,8,.35)';
      g.fillRect(0, k * 86, 1024, 1.4);
    }
    for (let i = 0; i < 520; i++) {
      const y = r() * 512,
        x = r() * 1024,
        w = 80 + r() * 420;
      g.strokeStyle = `rgba(${r() > 0.45 ? '58,34,14' : '214,176,132'},${0.04 + r() * 0.1})`;
      g.lineWidth = 0.6 + r() * 1.4;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + w * 0.3, y + r() * 5 - 2.5, x + w * 0.6, y + r() * 5 - 2.5, x + w, y + r() * 3);
      g.stroke();
    }
  });
  const woodM = c.own({ map: wood, roughness: 0.62 }),
    blob = canvasTex(128, 128, (g) => {
      const q = g.createRadialGradient(64, 64, 6, 64, 64, 63);
      q.addColorStop(0, 'rgba(0,0,0,.62)');
      q.addColorStop(0.62, 'rgba(0,0,0,.4)');
      q.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, 128, 128);
    });
  const blobM = new THREE.MeshBasicMaterial({
    map: blob,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  blobM.userData = { op: 0.8, tr: true };
  part.mats.push(blobM);
  const flatM = blobM.clone();
  flatM.polygonOffset = false;
  flatM.userData = { op: 0.55, tr: true };
  part.mats.push(flatM);
  const shadow = (w, d, x, z, parent = root, y = TOP + 0.03) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.32 + 1, d * 1.32 + 1), blobM);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const lineM = new THREE.LineBasicMaterial({ color: 0xffffff }),
    dashM = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 1.6, gapSize: 1.1 }),
    dimM = new THREE.LineBasicMaterial({ color: 0x1a56d6, depthTest: false });
  for (const m of [lineM, dashM, dimM]) {
    m.userData = { op: 1, tr: false };
    part.mats.push(m);
    m.toneMapped = false;
  }
  const lines = (pts, m, parent) => {
    const g = new THREE.BufferGeometry().setFromPoints(pts.map(V)),
      l = m === dashM ? new THREE.Line(g, m) : new THREE.LineSegments(g, m);
    if (m === dashM) l.computeLineDistances();
    if (m === dimM) l.renderOrder = 9;
    parent.add(l);
    return l;
  };
  const dimLine = ([a, b], parent, tick) => {
    const A = V(a),
      B = V(b),
      d = B.clone().sub(A).normalize(),
      n = Math.abs(d.x) > 0.7 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0),
      t = n.multiplyScalar(tick);
    lines(
      [a, b, A.clone().sub(t).toArray(), A.clone().add(t).toArray(), B.clone().sub(t).toArray(), B.clone().add(t).toArray()],
      dimM,
      parent,
    );
  };
  let table, mat, zone, parts, dims, paper, dust, chips, cloth, path;
  const drop = (o) => {
    if (!o) return;
    o.removeFromParent();
    o.traverse((x) => x.geometry?.dispose());
  };
  const add = (id, x, z, opt = {}) => {
    const g = new THREE.Group(),
      sub = GEAR[id](makeCtx({ id, group: g }), opt);
    const holder = new THREE.Group();
    holder.add(g);
    holder.position.set(x, TOP, z);
    if (opt.turn) g.rotation.y = opt.turn;
    root.add(holder);
    const sh = shadow(sub.size[0], sub.size[1], sub.cx || 0, sub.cz || 0, holder, 0.03);
    const dg = new THREE.Group();
    g.add(dg);
    const tg = new THREE.Group();
    g.add(tg);
    for (const d of sub.dims) dimLine(d, dg, 0.35);
    for (const d of sub.tipDims || []) dimLine(d, tg, 0.05);
    dg.visible = tg.visible = false;
    items[id] = { ...sub, id, g, holder, sh, dg, tg, x, z, home: holder.position.clone() };
    return items[id];
  };
  // mats каждого предмета собираем обходом: они гаснут вместе со столом
  const allMats = () => {
    const s = new Set(part.mats);
    root.traverse((o) => o.material && s.add(o.material));
    return s;
  };
  let mats = [];
  function layout({ W, D, gear, left, shaft }) {
    const k = JSON.stringify([W, D, gear, left, shaft]);
    if (k === key) return;
    key = k;
    const s = left ? -1 : 1,
      map = paper?.children[0].material;
    for (const o of Object.values(items)) drop(o.holder);
    items = {};
    [table, mat, zone, parts, dims, paper, dust, chips, ...root.children.filter((o) => o.userData.tmp)].forEach(drop);
    L = { W, D, s };
    table = c.mesh(new RoundedBoxGeometry(W + 26, 2.6, D + 15, 4, 0.5), woodM, 0, TOP - 1.3, 0);
    {
      const a = table.geometry.getAttribute('position'),
        n = table.geometry.getAttribute('normal'),
        u = table.geometry.getAttribute('uv');
      for (let i = 0; i < a.count; i++)
        u.setXY(i, a.getX(i) / 150 + 0.5, (Math.abs(n.getY(i)) > 0.5 ? a.getZ(i) : a.getY(i) + a.getZ(i)) / 75 + 0.5);
    }
    mat = c.mesh(new RoundedBoxGeometry(29, 0.2, 27, 2, 0.09), c.own({ color: 0x3b4048, roughness: 0.98 }), 0, TOP + 0.1, 0);
    shadow(16.5, 17, 0, 0, root, TOP + 0.215).userData.tmp = 1;
    zone = new THREE.Group();
    root.add(zone);
    const x = W / 2,
      z = D / 2,
      y = TOP + 0.05;
    lines(
      [
        [-x, y, -z],
        [x, y, -z],
        [x, y, z],
        [-x, y, z],
        [-x, y, -z],
      ],
      dashM,
      zone,
    );
    dims = new THREE.Group();
    root.add(dims);
    dimLine(
      [
        [-x, y, z + 3.2],
        [x, y, z + 3.2],
      ],
      dims,
      1,
    );
    dimLine(
      [
        [x + 4, y, -z],
        [x + 4, y, z],
      ],
      dims,
      1,
    );
    // место под снятые детали: дальний угол со стороны, где меньше работает рука
    const pw = x - 17,
      pd = D - 23 - 2,
      px = -s * (17 + pw / 2),
      pz = -z + pd / 2;
    L.parts = [px, pz, pw, pd];
    parts = new THREE.Group();
    root.add(parts);
    const f = c.mesh(
      new THREE.PlaneGeometry(pw - 1, pd - 1),
      (() => {
        const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, depthWrite: false });
        m.userData = { op: 0.13, tr: true };
        return m;
      })(),
      px,
      y,
      pz,
      parts,
    );
    f.rotation.x = -Math.PI / 2;
    const q = (pw - 1) / 2,
      r = (pd - 1) / 2;
    lines(
      [
        [px - q, y, pz - r],
        [px + q, y, pz - r],
        [px + q, y, pz + r],
        [px - q, y, pz + r],
        [px - q, y, pz - r],
      ],
      dashM,
      parts,
    );
    // лист под рукой, которая принимает винты
    paper = new THREE.Group();
    root.add(paper);
    const pm = map || c.own({ color: 0xd6d7d5, roughness: 0.85 });
    const sheet = c.mesh(new THREE.PlaneGeometry(29.7, 21), pm, 0, 0.04, 0, paper);
    sheet.rotation.x = -Math.PI / 2;
    sheet.position.y = 0.16;
    paper.position.set(-s * Math.min(x - 15.1, 32.2), TOP, z - 11.3);
    shadow(23.5, 16.4, 0, 0.3, paper, 0.03).material = flatM;
    if (gear) {
      // ближе к руке то, что нужно чаще
      const near = ['driver', 'spudger', 'tweezers'].filter((i) => gear.includes(i));
      const small = ['paste', 'putty', 'swabs', 'blower'].filter((i) => gear.includes(i));
      let gx = 19;
      for (const id of near) {
        const o = add(id, 0, 0, { shaft });
        o.holder.position.set(s * (gx + o.size[0] / 2), TOP, z - 1.5 - o.size[1] / 2);
        gx += o.size[0] + 2;
      }
      let nx = gx + 1;
      for (const id of small) {
        const o = add(id, 0, 0);
        o.holder.position.set(s * (nx + o.size[0] / 2), TOP, z - 2 - o.size[1] / 2);
        nx += o.size[0] + 1;
      }
      // свободное место поровну между предметами, чтобы не хватать соседний
      {
        const l = [...near, ...small].map((id) => items[id]),
          end = nx - 1,
          more = l.length > 1 ? Math.min(3, Math.max(0, (x - 3 - end) / (l.length - 1))) : 0;
        l.forEach((o, i) => {
          o.holder.position.x += s * more * i;
        });
      }
      // дальний ряд: то, что берут редко
      let fx = 19;
      for (const id of ['heat', 'ipa', 'brush'].filter((i) => gear.includes(i))) {
        const o = add(id, 0, 0);
        if (id === 'heat') {
          o.holder.position.set(s * (fx + 9.5), TOP, -z + 5);
          fx += 20;
          continue;
        }
        o.holder.position.set(s * (fx + o.size[0] / 2), TOP, -z + 1.5 + o.size[1] / 2);
        fx += o.size[0] + 2;
      }
      for (const o of Object.values(items)) {
        o.home = o.holder.position.clone();
      }
    }
    {
      // мусор первого шага
      add('mug', s * (x - 9), -z + 8);
      add('cookie', -s * (x - 15), z - 8);
      const cl = add('cloth', 0, 0);
      cloth = cl;
      items.wipe = cl;
      delete items.cloth;
      if (gear?.includes('cloth')) {
        const o = add('cloth', 0, 0);
        o.holder.position.set(s * (x - 8.5), TOP, -z + 15.5);
        o.home = o.holder.position.clone();
      }
      const R = z - 9;
      path = new THREE.CurvePath();
      const P = [
        [-x + 8, -R],
        [x - 8, -R],
        [x - 8, 0],
        [18.5, 0],
        [x - 8, 0.1],
        [x - 8, R],
        [-x + 8, R],
        [-x + 8, 0],
        [-18.5, 0],
      ];
      for (let i = 1; i < P.length; i++) path.add(new THREE.LineCurve3(V([P[i - 1][0], 0, P[i - 1][1]]), V([P[i][0], 0, P[i][1]])));
      const track = Array.from({ length: 161 }, (_, i) => path.getPoint(i / 160)),
        rnd = lcg(31);
      const scatter = (geo, m, n, sz) => {
        const im = new THREE.InstancedMesh(geo, m, n);
        im.frustumCulled = false;
        const list = [];
        const spots = Array.from({ length: 7 }, () => [(rnd() - 0.5) * (W - 14), (rnd() - 0.5) * (D - 10)]);
        while (list.length < n) {
          const p = spots[Math.floor(rnd() * spots.length)],
            a = rnd() * 6.3,
            d = Math.sqrt(rnd()) * 9,
            px = p[0] + Math.cos(a) * d,
            pz = p[1] + Math.sin(a) * d * 0.8;
          if (Math.abs(px) > x - 1 || Math.abs(pz) > z - 1 || (Math.abs(px) < 15.5 && Math.abs(pz) < 14.5)) continue;
          let t = track.findIndex((q) => Math.abs(q.x - px) < 9.5 && Math.abs(q.z - pz) < 10);
          if (t < 0) t = 160;
          list.push({
            p: new THREE.Vector3(px, TOP + 0.08, pz),
            q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 0.5, rnd() * 6, rnd() * 0.5)),
            s: sz * (0.5 + rnd()),
            t: t / 160,
          });
        }
        im.userData.list = list;
        root.add(im);
        return im;
      };
      dust = scatter(new THREE.DodecahedronGeometry(0.3), c.own({ color: 0xc99a5c, roughness: 0.95 }), 170, 1);
      chips = scatter(new THREE.TorusGeometry(0.5, 0.085, 5, 10, 2.8), c.own({ color: 0x6f767f, metalness: 0.85, roughness: 0.3 }), 130, 1);
    }
    mats = [...allMats()];
    for (const m of mats) m.userData.op ??= m.opacity;
  }
  const M4 = new THREE.Matrix4(),
    Z = new THREE.Vector3();
  let mode = '',
    T = 0,
    focus = null;
  function anim(id, t) {
    mode = id;
    T = t;
    const d = id === 'desk',
      wt = clamp01((t - 0.3) / 0.55);
    mat.visible = !d || t > 0.9;
    for (const im of [dust, chips]) {
      im.visible = d && t < 0.88;
      if (im.visible) {
        im.userData.list.forEach((p, i) =>
          im.setMatrixAt(i, M4.compose(p.p, p.q, Z.setScalar(p.s * (1 - ss(p.t - 0.01, p.t + 0.015, wt))))),
        );
        im.instanceMatrix.needsUpdate = true;
      }
    }
    for (const [k, sx] of [
      ['mug', 1],
      ['cookie', -1],
    ]) {
      const o = items[k],
        u = ss(0.12, 0.3, t);
      o.holder.visible = d && u < 1;
      o.holder.position.x = o.home.x + sx * L.s * u * 26;
      o.holder.position.y = TOP + u * 5;
      o.g.scale.setScalar(1 - 0.999 * ss(0.75, 1, u));
      o.sh.visible = u < 0.1;
    }
    cloth.holder.visible = d && t > 0.22 && t < 0.93;
    if (cloth.holder.visible) {
      const p = path.getPoint(wt),
        a = ss(0.22, 0.3, t),
        b = ss(0.86, 0.93, t);
      cloth.holder.position.set(p.x, TOP + (1 - a) * 9 + b * 9, p.z);
      cloth.g.scale.set(1.35 * Math.max(0.01, a - b), 1, 1.2 * Math.max(0.01, a - b));
    }
    zone.visible = true;
    dims.visible = d && t > 0.88;
    parts.visible = !d && T > 0.55;
    paper.visible = !d;
    if (!d) {
      const l = Object.values(items).filter((o) => o !== cloth && o.id !== 'mug' && o.id !== 'cookie');
      const n = l.length + 1;
      [null, ...l].forEach((o, i) => {
        const u = ss((i / n) * 0.85, (i / n) * 0.85 + 0.15, t),
          h = o ? o.holder : paper;
        h.visible = u > 0;
        if (o) {
          h.position.copy(o.home);
          h.position.y = TOP + (1 - u) * 7;
          o.sh.visible = u > 0.7;
        } else h.position.y = TOP + (1 - u) * 5;
      });
    } else for (const o of Object.values(items)) if (o !== cloth && o.id !== 'mug' && o.id !== 'cookie') o.holder.visible = false;
    for (const o of Object.values(items)) {
      o.dg.visible = focus === o.id;
      o.tg.visible = focus === 'tip' && o.id === 'driver';
    }
  }
  const at = (o, p) => {
    o.holder.updateMatrixWorld(true);
    return o.g.localToWorld(V(p));
  };
  // подписи: что убрать, размеры, названия инструментов
  function tags(names) {
    if (!L) return [];
    const mid = (d) => [(d[0][0] + d[1][0]) / 2, (d[0][1] + d[1][1]) / 2, (d[0][2] + d[1][2]) / 2],
      x = L.W / 2,
      z = L.D / 2,
      y = TOP + 0.1;
    if (mode === 'desk') {
      if (T < 0.88) {
        const l = [];
        if (T < 0.2) l.push({ id: 'dk-mug', t: 'Напитки и еда', v: items.mug.holder.position.clone().setY(TOP + 8) });
        if (T < 0.75)
          for (const [id, t, im] of [
            ['dk-dust', 'Крошки', dust],
            ['dk-chips', 'Металлическая стружка', chips],
          ]) {
            const ok = (p) =>
                p.t > clamp01((T - 0.3) / 0.55) + 0.04 &&
                Math.abs(p.p.x) > 21 &&
                p.p.distanceTo(items.cookie.home) > 9 &&
                p.p.distanceTo(items.mug.home) > 9,
              a =
                im.userData.list.find((p) => ok(p) && (im === chips ? p.p.x * L.s < 0 && p.p.z > 0 : p.p.x * L.s > 0 && p.p.z < 4)) ||
                im.userData.list.find(ok);
            if (a) l.push({ id, t, v: a.p });
          }
        return l;
      }
      return [
        { id: 'dk-w', t: `≈ ${L.W} см`, v: V([0, y, z + 3.2]), st: 1 },
        { id: 'dk-d', t: `≈ ${L.D} см`, v: V([x + 4, y, 0]), st: 1 },
      ];
    }
    if (focus === 'sheet') return [];
    const o = items[focus === 'tip' ? 'driver' : focus];
    if (o)
      return [
        ...(focus === 'tip' ? o.tipDims : o.dims).map((d, i) => ({
          id: `dd-${focus}-${i}`,
          t: d[2],
          v: at(o, mid(d)),
          st: 1,
          r: focus === 'tip' ? 52 : 0,
        })),
        ...(focus === 'tip'
          ? [{ id: 'dd-star', t: 'жало Torx T8', v: at(o, [0, o.tip[1], o.tip[2] + 0.3]), r: 66 }]
          : (o.notes || []).map((n, i) => ({ id: `dn-${focus}-${i}`, t: n[0], v: at(o, n[1]) }))),
      ];
    let row = 0;
    const l = Object.values(items)
      .filter((o) => names[o.id] && o.holder.visible && o !== cloth)
      .map((o) => {
        const front = o.home.z > 2,
          dn = front && row++ % 2;
        return {
          id: 'dk-' + o.id,
          gear: o.id,
          t: names[o.id],
          dn,
          r: front ? 30 : 46,
          v: o.holder.position.clone().add(new THREE.Vector3(o.cx || 0, 0.6, front ? (o.cz || 0) + (dn ? 0.46 : -0.42) * o.size[1] : 0)),
        };
      });
    if (paper.visible) l.push({ id: 'dk-sheet', gear: 'sheet', t: 'Лист для винтов', v: paper.position.clone(), big: 1 });
    if (parts.visible) l.push({ id: 'dk-parts', t: 'Место для снятых деталей', v: V([L.parts[0], y, L.parts[1]]), st: 1 });
    return l;
  }
  function frame() {
    // что показать камере
    if (focus === 'sheet') {
      const p = paper.position;
      return [
        [new THREE.Box3(new THREE.Vector3(p.x - 14.8, TOP, p.z - 10.5), new THREE.Vector3(p.x + 14.8, TOP + 0.1, p.z + 10.5))],
        [0, 1, 0.12],
      ];
    }
    const o = items[focus === 'tip' ? 'driver' : focus];
    if (focus === 'tip') {
      const p = o.home.clone().add(V(o.tip));
      return [
        [new THREE.Box3(p.clone().add(new THREE.Vector3(-0.2, -0.2, -0.1)), p.clone().add(new THREE.Vector3(0.2, 0.2, 0.5)))],
        [0.55, 0.62, -1],
      ];
    }
    if (o) {
      const b = new THREE.Box3(),
        h = o.home;
      b.min.set(h.x + (o.cx || 0) - o.size[0] / 2 - 1, TOP, h.z + (o.cz || 0) - o.size[1] / 2);
      b.max.set(
        h.x + (o.cx || 0) + o.size[0] / 2 + 1,
        TOP + ((id) => ({ heat: 8, ipa: 12.7, blower: 5 })[id] || 1.5)(o.id),
        h.z + (o.cz || 0) + o.size[1] / 2,
      );
      return [[b], o.view];
    }
    const x = L.W / 2 + 13,
      z = L.D / 2 + 7;
    return [
      [
        new THREE.Box3(new THREE.Vector3(-x, TOP, -z), new THREE.Vector3(x, TOP + 1, z)),
        new THREE.Box3(new THREE.Vector3(-8, TOP, -8), new THREE.Vector3(8, 7.4, 8)),
      ],
      [0, 1.3, 1],
    ];
  }
  const setPaper = (canvas) => {
    const m = paper.children[0],
      t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    if (m.material.map) m.material.map.dispose();
    else m.material = c.own({ color: 0xd6d7d5, roughness: 0.85 });
    m.material.map = t;
    m.material.needsUpdate = true;
    mats = [...allMats()];
    for (const x of mats) x.userData.op ??= x.opacity;
  };
  let k = 0;
  const fade = (on, step) => {
    const v = on ? Math.min(1, k + step) : Math.max(0, k - step);
    if (v === k) return false;
    k = v;
    root.visible = k > 0;
    for (const m of mats) {
      const tr = k < 1 || !!m.userData.tr;
      if (m.transparent !== tr) {
        m.transparent = tr;
        m.needsUpdate = true;
      }
      m.opacity = (m.userData.op ?? 1) * k;
    }
    return true;
  };
  return {
    root,
    layout,
    anim,
    tags,
    frame,
    setPaper,
    fade,
    get items() {
      return items;
    },
    set focus(v) {
      focus = v;
      if (L) anim(mode || 'tools', T);
    },
    get focus() {
      return focus;
    },
    GEAR,
  };
}
// превью инструмента для списка
export function gearModel(id, opt) {
  const g = new THREE.Group(),
    r = id === 'screw' ? null : GEAR[id](makeCtx({ id, group: g }), opt);
  return { g, r };
}
