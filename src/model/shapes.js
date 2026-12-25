import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const DS = THREE.DoubleSide,
  V = (a) => new THREE.Vector3(...a);
function canvasTex(w, h, draw, color = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const lcg = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
// сотовая сетка: белое = металл, чёрное = отверстие. mask(x, y) оставляет сетку только в нужной области
function hexAlpha(w, h, pitch, rad, mask) {
  const k = Math.min(1024 / Math.max(w, h), 150);
  return canvasTex(
    Math.round(w * k),
    Math.round(h * k),
    (g, W, H) => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#000';
      const dy = (pitch * Math.sqrt(3)) / 2;
      for (let j = 0, y = dy / 2; y < h; j++, y += dy)
        for (let x = ((j % 2) * pitch) / 2 + pitch / 2; x < w; x += pitch) {
          if (mask && !mask(x - w / 2, h / 2 - y)) continue;
          g.beginPath();
          for (let a = 0; a < 6; a++) {
            const t = Math.PI / 6 + (a * Math.PI) / 3;
            g.lineTo((x + Math.cos(t) * rad) * k, (y + Math.sin(t) * rad) * k);
          }
          g.fill();
        }
    },
    false,
  );
}
function sticker(lines, w = 512, h = 256, bg = '#c4c5c6') {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#15171a';
    g.textBaseline = 'top';
    let y = 24;
    for (const [t, s, b] of lines) {
      g.font = `${b || 500} ${s}px Helvetica, Arial, sans-serif`;
      g.fillText(t, 26, y);
      y += s * 1.35;
    }
  });
}

const grain = canvasTex(
  128,
  128,
  (g) => {
    const rnd = lcg(43);
    for (let i = 0; i < 16384; i++) {
      const v = 188 + Math.floor(rnd() * 67);
      g.fillStyle = 'rgb(' + [v, v, v] + ')';
      g.fillRect(i % 128, i >> 7, 1, 1);
    }
  },
  false,
);
grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
export const LIB = {
  rim: { color: 0xbc714b, metalness: 0.48, roughness: 0.48 },
  rib: { color: 0x1a1a1b, roughness: 0.58 },
  tin: { color: 0x797773, roughness: 0.36, metalness: 0.68 },
  hole: { color: 0x030303, roughness: 0.95 },
  plastic: { color: 0x131314, roughness: 0.6 },
  metalBlack: { color: 0x222123, roughness: 0.5, metalness: 0.1 },
  alu: { color: 0x9a8c7c, metalness: 0.5, roughness: 0.45 },
  plate: { color: 0xa79f94, metalness: 0.75, roughness: 0.5 },
  copper: { color: 0xce7547, metalness: 0.9, roughness: 0.34 },
  port: { color: 0x5d5a57, metalness: 0.7, roughness: 0.42 },
  steel: { color: 0x858280, metalness: 0.85, roughness: 0.4 },
  gold: { color: 0xc69a45, metalness: 0.9, roughness: 0.38 },
  brass: { color: 0x9c8147, metalness: 0.85, roughness: 0.45 },
  screw: { color: 0x6b4d3a, metalness: 0.8, roughness: 0.42 },
  pcb: { color: 0x0e0e10, roughness: 0.5 },
  pcbGreen: { color: 0x0f4a2c, roughness: 0.55 },
  pcbBlue: { color: 0x12306f, roughness: 0.5 },
  chip: { color: 0x17171a, roughness: 0.42 },
  die: { color: 0x868b91, metalness: 0.7, roughness: 0.28 },
  substrate: { color: 0x7c7e7a, metalness: 0.5, roughness: 0.55 },
  white: { color: 0xd2d2cd, roughness: 0.6 },
  usbBlue: { color: 0x1d4fb0, roughness: 0.5 },
  flex: { color: 0x141416, roughness: 0.5 },
  paste: { color: 0x9a9da1, roughness: 0.9 },
  putty: { color: 0xd98c78, roughness: 0.95 },
  cable: { color: 0x0b0b0c, roughness: 0.55 },
  tape: { color: 0xa3981f, roughness: 0.7 },
  blade: { color: 0x242426, roughness: 0.56, side: DS },
  choke: { color: 0x55575a, metalness: 0.5, roughness: 0.55 },
  foam: { color: 0x0a0a0b, roughness: 1 },
};
const RUB = { color: 0x09090a, roughness: 0.95 };

export function makeCtx(part) {
  const lib = {};
  part.mats = [];
  part.stages = [];
  const reg = (m, noHL) => {
    if (!(m.metalness > 0.3)) m.envMapIntensity = 0.85;
    m.userData = { op: m.opacity, tr: m.transparent, noHL: !!noHL };
    part.mats.push(m);
    return m;
  };
  const c = {
    g: part.group,
    m: (k) => lib[k] || (lib[k] = reg(new THREE.MeshStandardMaterial({ roughnessMap: grain, ...LIB[k] }))),
    own: (p, noHL) => reg(new THREE.MeshStandardMaterial(p), noHL),
    mesh(geo, mat, x = 0, y = 0, z = 0, parent = part.group) {
      const o = new THREE.Mesh(geo, typeof mat === 'string' ? c.m(mat) : mat);
      o.position.set(x, y, z);
      parent.add(o);
      return o;
    },
    box: (w, h, d, mat, x, y, z, parent) => c.mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent),
    rbox: (w, h, d, r, mat, x, y, z, parent) => c.mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat, x, y, z, parent),
    // короб по границам
    bb: (x0, x1, y0, y1, z0, z1, mat, parent) => c.box(x1 - x0, y1 - y0, z1 - z0, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, parent),
    cyl(r, h, mat, x, y, z, axis = 'y', seg = 24, parent) {
      const o = c.mesh(new THREE.CylinderGeometry(r, r, h, seg), mat, x, y, z, parent);
      if (axis === 'x') o.rotation.z = Math.PI / 2;
      if (axis === 'z') o.rotation.x = Math.PI / 2;
      return o;
    },
    ring(r0, r1, h, mat, x, y, z, axis = 'y') {
      const s = new THREE.Shape();
      s.absarc(0, 0, r1, 0, Math.PI * 2);
      const p = new THREE.Path();
      p.absarc(0, 0, r0, 0, Math.PI * 2, true);
      s.holes.push(p);
      const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 20 });
      g.translate(0, 0, -h / 2);
      if (axis === 'y') g.rotateX(Math.PI / 2);
      return c.mesh(g, mat, x, y, z);
    },
    plane(w, h, mat, x, y, z, face = 'z') {
      const o = c.mesh(new THREE.PlaneGeometry(w, h), mat, x, y, z);
      o.rotation.set(
        ...{
          z: [0, 0, 0],
          '-z': [0, Math.PI, 0],
          x: [0, Math.PI / 2, 0],
          '-x': [0, -Math.PI / 2, 0],
          y: [-Math.PI / 2, 0, 0],
          '-y': [Math.PI / 2, 0, 0],
        }[face],
      );
      return o;
    },
    hex(w, h, x, y, z, face, col = 0x111112, mask, pitch = 0.36, rad = 0.155) {
      return c.plane(
        w,
        h,
        c.own({ color: col, roughness: 0.55, alphaMap: hexAlpha(w, h, pitch, rad, mask), alphaTest: 0.5, side: DS }),
        x,
        y,
        z,
        face,
      );
    },
    slabXY(pts, z0, z1, mat, holes = []) {
      const s = shape(pts);
      holes.forEach((h) => s.holes.push(path(h)));
      const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false, curveSegments: 40 });
      g.translate(0, 0, z0);
      return c.mesh(g, mat);
    },
    slabXZ(pts, y0, y1, mat, holes = []) {
      const f = (a) => a.map(([x, z, ...r]) => [x, -z, ...r]);
      const s = shape(f(pts));
      holes.forEach((h) => s.holes.push(path(f(h))));
      const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      g.translate(0, y0, 0);
      return c.mesh(g, mat);
    },
    usb(x, y, w, h, z0, z1, tongue = 'chip') {
      const dir = Math.sign(z1 - z0),
        d = Math.abs(z1 - z0),
        lan = h > 0.9,
        video = w > 1.4,
        t = lan ? 0.09 : 0.035;
      const box = (a, b, l, m, u, v, r) => c.box(a, b, l, m, x + u, y + v, z1 - dir * (r + l / 2));
      box(w, h, 0.16, 'chip', 0, 0, d - 0.16);
      for (const k of [-1, 1]) {
        box(w, t, d, 'port', 0, (k * (h - t)) / 2, 0);
        box(t, h - 2 * t, d, 'port', (k * (w - t)) / 2, 0, 0);
        if (!lan && w > 1)
          for (const j of [-1, 1]) {
            box(0.17, 0.007, 0.23, 'hole', j * 0.31, (k * h) / 2, 0.3);
            box(0.14, 0.012, 0.15, 'tin', j * 0.31, (k * h) / 2, 0.38);
          }
        if (video && (w < 1.5 || k > 0)) box(0.14, 0.14, d - 0.17, 'port', k * (w / 2 - 0.1), -0.16, 0.01).rotation.z = Math.PI / 4;
      }
      const n = lan ? 8 : video ? 19 : tongue ? 4 : 12,
        v = lan ? 0.32 : video || !tongue ? 0 : 0.09;
      if (!lan) box(w * 0.78, h * 0.24, d - 0.25, tongue || 'chip', 0, v, 0.09);
      for (let i = 0; i < n; i++) box((w * 0.35) / n, 0.018, d - 0.36, 'gold', w * 0.68 * ((i + 0.5) / n - 0.5), v - h * 0.12, 0.2);
    },
    // плоский шлейф: длина не меняется, он только разгибается вокруг своей ширины. bends = [от, до по длине, градусы, начало, конец по времени]
    ribbon(pts, w, dir, step, bends, mat) {
      const N = 60,
        base = new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal').getSpacedPoints(N),
        ax = V(dir).normalize(),
        geo = ribbonGeo(N, w);
      const nodes = (done) => {
        const u = done(step);
        if (!u) return base;
        const out = [base[0].clone()];
        for (let i = 0; i < N; i++) {
          const t = (i + 0.5) / N;
          let a = 0;
          for (const [s0, s1, deg, u0, u1, st] of bends) a += deg * ss(u0, u1, st ? done(st) : u) * ss(s0, s1, t);
          out.push(
            base[i + 1]
              .clone()
              .sub(base[i])
              .applyAxisAngle(ax, (a * Math.PI) / 180)
              .add(out[i]),
          );
        }
        return out;
      };
      return c.flex(
        geo,
        mat,
        (done) => ribbonSet(geo, nodes(done), ax, w),
        [...new Set([step, ...bends.map((b) => b[5]).filter(Boolean)])],
        (done) => ({ p: nodes(done)[N] }),
      );
    },
    // провод: цепочка звеньев постоянной длины, огибает препятствия. runs = [{ step, end: 0 | 1, hold: точка зажима, path, rot }]
    rope(pts, r, mat, runs, tip, at) {
      const N = 96,
        base = new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal').getSpacedPoints(N),
        geo = tubeGeo(N, r),
        F = 26;
      for (const k of runs) k.frames = ropeSim(base, k, r, F);
      const nodes = (done) => {
        let out = base;
        for (const k of runs) {
          const u = ease(done(k.step));
          if (!u) continue;
          if (out === base) out = base.slice();
          const f = u * F,
            i = Math.min(F - 1, Math.floor(f));
          for (let n = k.lo; n <= k.hi; n++) out[n] = k.frames[i][n - k.lo].clone().lerp(k.frames[i + 1][n - k.lo], f - i);
        }
        return out;
      };
      const off = tip ? V(at).sub(base[0]) : null,
        back = runs.find((k) => !k.end);
      const tipAt = (done) => {
        const n = nodes(done)[0],
          q = new THREE.Quaternion();
        if (back?.rot)
          q.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(...back.rot.map((x) => (x * Math.PI) / 180))), ease(done(back.step)));
        if (back?.rock) {
          const u = done(back.step);
          q.multiply(
            new THREE.Quaternion().setFromAxisAngle(V([1, 0, 0]), 0.13 * Math.sin(u * 40) * ss(0, 0.04, u) * (1 - ss(0.22, 0.3, u))),
          );
        }
        return { p: n.clone().add(off.clone().applyQuaternion(q)), q };
      };
      return c.flex(
        geo,
        mat,
        (done) => tubeSet(geo, nodes(done), r),
        runs.map((k) => k.step),
        tip ? tipAt : (done) => ({ p: nodes(done)[N] }),
        tip,
      );
    },
    flex(geo, mat, set, steps, tipAt, tip) {
      const o = c.mesh(geo, mat);
      o.frustumCulled = false;
      o.userData.keep = o.userData.flex = true;
      set(() => 0);
      part.stages.push({ mesh: o, set, steps, tipAt, tip });
      return o;
    },
  };
  return c;
}
function trace(s, pts) {
  pts.forEach((p, i) => {
    if (p[2] === 'arc') s.absarc(p[0], p[1], p[3], p[4], p[5], p[6]);
    else i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]);
  });
  return s;
}
const shape = (p) => trace(new THREE.Shape(), p),
  path = (p) => trace(new THREE.Path(), p);
const rect = (x0, x1, y0, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const disc = (x, y, r) =>
  Array.from({ length: 20 }, (_, i) => [x + r * Math.cos((i / 10) * Math.PI), y + r * Math.sin((i / 10) * Math.PI)]);
function smooth(points) {
  const p = points.map(V),
    out = [p[0]];
  for (let i = 1; i < p.length; i++) for (let k = 1; k <= 5; k++) out.push(p[i - 1].clone().lerp(p[i], k / 5));
  const cv = new THREE.CatmullRomCurve3(out, false, 'centripetal');
  cv.getUtoTmapping = (u) => u;
  return cv; // одинаковая развёртка у всех положений
}
const ss = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function ribbonGeo(N) {
  const idx = [],
    col = [];
  for (let i = 0; i <= N; i++) {
    const e = i < 5 || i > N - 6 ? 1 : 0.17;
    col.push(e, e, e, e, e, e);
    if (i) {
      const a = i * 2;
      idx.push(a - 2, a - 1, a, a - 1, a + 1, a);
    }
  }
  const g = new THREE.BufferGeometry(),
    uv = [];
  for (let i = 0; i <= N; i++) uv.push(0, i / N, 1, i / N);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
function ribbonSet(g, p, ax, w) {
  const a = g.getAttribute('position'),
    d = ax.clone().multiplyScalar(w / 2);
  p.forEach((q, i) => {
    a.setXYZ(i * 2, q.x - d.x, q.y - d.y, q.z - d.z);
    a.setXYZ(i * 2 + 1, q.x + d.x, q.y + d.y, q.z + d.z);
  });
  a.needsUpdate = true;
  g.computeVertexNormals();
}
const RS = 7;
function tubeGeo(N) {
  const idx = [];
  for (let i = 0; i < N; i++)
    for (let k = 0; k < RS; k++) {
      const a = i * RS + k,
        b = i * RS + ((k + 1) % RS);
      idx.push(a, b, a + RS, b, b + RS, a + RS);
    }
  const g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array((N + 1) * RS * 3), 3));
  g.setIndex(idx);
  return g;
}
function tubeSet(g, p, r) {
  const a = g.getAttribute('position'),
    n = g.getAttribute('normal'),
    t = new THREE.Vector3(),
    u = new THREE.Vector3(0, 1, 0),
    v = new THREE.Vector3(),
    d = new THREE.Vector3();
  p.forEach((q, i) => {
    t.copy(p[Math.min(p.length - 1, i + 1)])
      .sub(p[Math.max(0, i - 1)])
      .normalize();
    u.addScaledVector(t, -u.dot(t));
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0).addScaledVector(t, -t.x);
    u.normalize();
    v.crossVectors(t, u);
    for (let k = 0; k < RS; k++) {
      const f = (k / RS) * Math.PI * 2;
      d.copy(u).multiplyScalar(Math.cos(f)).addScaledVector(v, Math.sin(f));
      n.setXYZ(i * RS + k, d.x, d.y, d.z);
      a.setXYZ(i * RS + k, q.x + d.x * r, q.y + d.y * r, q.z + d.z * r);
    }
  });
  a.needsUpdate = n.needsUpdate = true;
}
// препятствия для проводов: рёбра с трубками, плита с платой, кожух, блок питания с передней платой
const WALL = {
  fins: [-6.56, 7.16, -1.6, 6.4, -3.75, 5.45],
  base: [-7.2, 7.2, -2.62, -1.62, -4.95, 6.87],
  shroud: [-6.76, 7.21, 0.2, 6.96, -7.14, -2.4],
  psu: [-7.12, 7.12, -6.9, -2.6, -7, 6.75],
};
function ropeSim(base, run, r, F) {
  // свободный конец идёт по path, длина провода постоянна, изгиб плавный
  const N = base.length - 1,
    h = V(run.hold);
  let hi = 0,
    best = 1e9;
  base.forEach((p, i) => {
    const d = p.distanceTo(h);
    if (d < best) {
      best = d;
      hi = i;
    }
  });
  run.lo = run.end ? hi : 0;
  run.hi = run.end ? N : hi;
  const seg = base.slice(run.lo, run.hi + 1);
  if (run.end) seg.reverse(); // seg[0]: свободный конец, seg[n]: зажим
  const n = seg.length - 1,
    L = seg[0].distanceTo(seg[1]),
    total = seg.reduce((a, p, i) => a + (i ? p.distanceTo(seg[i - 1]) : 0), 0),
    H = seg[n],
    T = seg[n - 2].clone().sub(H).normalize(),
    E = V(run.exit).normalize(),
    E0 = seg[2].clone().sub(seg[0]).normalize();
  const way = new THREE.CatmullRomCurve3([seg[0], ...run.path.map(V)], false, 'centripetal'),
    out = [seg],
    d = new THREE.Vector3(),
    walls = (run.walls || ['fins', 'base', 'shroud', 'psu']).map((k) => WALL[k]);
  const arc = (P, e) => {
    const bez = (k) => new THREE.CubicBezierCurve3(P, P.clone().addScaledVector(e, k), H.clone().addScaledVector(T, k), H);
    let a = 0.01,
      b = total * 1.6;
    for (let i = 0; i < 22; i++) {
      const m = (a + b) / 2;
      bez(m).getLength() < total ? (a = m) : (b = m);
    }
    return bez(a).getSpacedPoints(n);
  };
  for (let f = 1; f <= F; f++) {
    const u = f / F,
      goal = way.getPointAt(u);
    d.copy(goal).sub(H);
    if (d.length() > total * 0.985) goal.copy(H).add(d.setLength(total * 0.985));
    const k = ss(0, 0.55, u),
      A = arc(goal, E0.clone().lerp(E, k).normalize()),
      lift = goal.clone().sub(seg[0]),
      p = seg.map((v, i) =>
        v
          .clone()
          .addScaledVector(lift, Math.pow(1 - i / n, 2))
          .lerp(A[i], k),
      );
    for (let it = 0; it < 90; it++) {
      p[0].copy(goal);
      p[n].copy(H);
      for (let i = 1; i <= n; i++) {
        d.copy(p[i]).sub(p[i - 1]);
        const l = d.length() || 1e-6,
          a = i > 1 ? 1 : 0,
          b = i < n ? 1 : 0;
        d.multiplyScalar((l - L) / l / (a + b));
        if (a) p[i - 1].add(d);
        if (b) p[i].sub(d);
      }
      if (it % 3 === 0)
        for (const [x0, x1, y0, y1, z0, z1] of walls)
          for (let i = 1; i < n; i++) {
            const q = p[i],
              e = r + 0.03,
              a = [q.x - x0 + e, x1 + e - q.x, q.y - y0 + e, y1 + e - q.y, q.z - z0 + e, z1 + e - q.z];
            let m = 0;
            for (let j = 0; j < 6; j++) if (a[j] < a[m]) m = j;
            if (a[m] > 0 && a[m] < 1.6) q.setComponent(m >> 1, q.getComponent(m >> 1) + (m & 1 ? a[m] : -a[m]) * 0.5);
          }
      if (it < 82)
        for (let i = 2; i < n - 1; i++) {
          d.copy(p[i - 2])
            .add(p[i + 2])
            .multiplyScalar(-1)
            .addScaledVector(p[i - 1], 4)
            .addScaledVector(p[i + 1], 4)
            .multiplyScalar(1 / 6)
            .sub(p[i]);
          p[i].addScaledVector(d, 0.5 * k);
        } // сглаживает рябь, не меняя общей дуги
    }
    out.push(p);
  }
  if (run.end) for (const f of out) f.reverse();
  return out;
}

/* ---------- CAD Valve ---------- */
// файл готовит Valve, здесь он уже упрощён: координаты сжаты до 16 бит
let CAD;
export async function loadCad(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`CAD: ${r.status}`);
  CAD = await r.json();
}
const b64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0)).buffer;
function cadGeo(name) {
  const d = CAD[name],
    q = new Uint16Array(b64(d.p)),
    pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) {
    const a = i % 3;
    pos[i] = (d.min[a] + (q[i] / 65535) * (d.max[a] - d.min[a])) * 0.1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(d.i32 ? new Uint32Array(b64(d.i)) : new Uint16Array(b64(d.i)), 1));
  g.computeVertexNormals();
  return g;
}

/* ---------- общие размеры (снято с фото iFixit, привязано к вырезам CAD) ---------- */
const FP = { usb: [-6.15, -3.04], y: -6.48, sdY: -6.705, led: 5.61, power: 6.885 };
const REAR = {
  dp: [5.595, -6.29, 1.65, 0.52],
  hdmi: [2.81, -6.29, 1.46, 0.52],
  ac: [0, -6.115],
  eth: [-3, -6.01, 1.38, 1.1],
  usbC: [-5.785, -3.54, 0.88, 0.32],
  usbA: [
    [-5.785, -6.285, 1.3, 0.56],
    [-5.785, -4.855, 1.3, 0.56],
  ],
};
export const FAN_C = [0, 1.05, -6.05];
const OUT = -7.76,
  MB = -2.5,
  TOP = MB + 0.08,
  BOT = MB - 0.08;
// контур материнской платы: четыре «ушка» по углам
const mbOutline = [
  [-7.18, 6.85],
  [-4.2, 6.85],
  [-4.2, 5.95],
  [5.35, 5.95],
  [5.35, 6.85],
  [7.18, 6.85],
  [7.18, -4.93],
  [5.5, -4.93],
  [5.5, -4.0],
  [-5.25, -4.0],
  [-5.25, -4.9],
  [-7.18, -4.9],
];
const plateOutline = [
  [-7.18, 6.85],
  [-4.2, 6.85],
  [-4.2, 5.95],
  [5.35, 5.95],
  [5.35, 6.85],
  [6.32, 6.85],
  [6.32, 6.0],
  [7.18, 6.0],
  [7.18, -4.93],
  [5.5, -4.93],
  [5.5, -4.0],
  [-5.25, -4.0],
  [-5.25, -4.9],
  [-7.18, -4.9],
  [-7.18, 2.15],
  [-6.68, 2.15],
  [-6.68, 3.37],
  [-7.18, 3.37],
];
const VRAM = [
  [4.36, 3.58],
  [2.53, 3.58],
  [6.28, 1.67],
  [6.28, -0.13],
];
const mbTex = (bottom) =>
  canvasTex(1460, 1200, (g, w, h) => {
    const k = 100,
      X = (x) => (x + 7.3) * k,
      Z = (z) => (z + 5) * k,
      rnd = lcg(bottom ? 5 : 7);
    g.fillStyle = '#a9603d';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#101113';
    g.fillRect(X(-7.05), Z(-3.85), 1410, 966);
    g.fillRect(X(6.36), Z(5.8), 90, 110);
    if (!bottom) {
      g.fillRect(X(-5.75), Z(5.8), 150, 110);
      g.fillRect(X(-7.18), Z(-4.95), 193, 120);
    }
    const pads = (x, z, n, m, dx, dz) => {
      for (let i = 0; i < n; i++)
        for (let j = 0; j < m; j++) {
          if (rnd() < 0.18) continue;
          const a = X(x + i * dx),
            b = Z(z + j * dz);
          g.fillStyle = '#888074';
          g.fillRect(a, b, 10, 5);
          g.fillStyle = rnd() > 0.48 ? '#493e2e' : '#242426';
          g.fillRect(a + 2, b, 6, 5);
        }
    };
    if (bottom) {
      pads(-3.72, -1.21, 16, 10, 0.17, 0.143);
      pads(2.43, -0.27, 12, 14, 0.17, 0.14);
      pads(-0.18, -1.23, 8, 10, 0.17, 0.14);
      pads(0.93, 3.93, 31, 10, 0.18, 0.17);
      pads(-6.84, -3.6, 22, 6, 0.18, 0.19);
    } else {
      pads(-6.55, 1.42, 31, 12, 0.18, 0.19);
      pads(-4.9, -3.6, 11, 7, 0.18, 0.19);
      pads(1.4, 4.59, 27, 7, 0.19, 0.17);
      g.fillStyle = '#acaca6';
      g.font = '15px monospace';
      g.fillText('F7F MB   REV A', X(-5.94), Z(2.32));
    }
    for (const [x, z] of [
      [6.1, 3.21],
      [1.07, -1.69],
      [6.12, -1.67],
      [1.12, 3.21],
      [-5.43, -1.69],
      [-5.43, 0.4],
      [5.86, 6.37],
      [-6.6, 6.36],
      [6.47, -4.47],
      [-6.47, -4.3],
    ]) {
      g.fillStyle = '#b9714a';
      g.beginPath();
      g.arc(X(x), Z(z), 32, 0, 7);
      g.fill();
      g.fillStyle = '#161618';
      g.beginPath();
      g.arc(X(x), Z(z), 20, 0, 7);
      g.fill();
    }
    g.strokeStyle = 'rgba(150,160,175,.17)';
    g.lineWidth = 2;
    for (let i = 0; i < 300; i++) {
      let x = X(-6.9) + rnd() * 1380,
        y = Z(-3.7) + rnd() * 930;
      g.beginPath();
      g.moveTo(x, y);
      for (let j = 0; j < 3; j++) {
        const d = (rnd() - 0.5) * 200;
        rnd() > 0.5 ? (x += d) : (y += d);
        g.lineTo(Math.min(X(6.9), Math.max(X(-6.9), x)), Math.min(Z(5.7), Math.max(Z(-3.7), y)));
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(214,190,130,.6)';
    for (let i = 0; i < 420; i++) {
      g.beginPath();
      g.arc(X(-6.9) + rnd() * 1380, Z(-3.7) + rnd() * 930, 2.2, 0, 7);
      g.fill();
    }
  });
function mbFace(c, y, tex) {
  const g = new THREE.ShapeGeometry(shape(mbOutline.map(([x, z]) => [x, -z])));
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 7.3) / 14.6, 1 - (-p.getY(i) + 5) / 12);
  g.rotateX(-Math.PI / 2);
  c.mesh(g, c.own({ map: tex, roughness: 0.5, side: DS }), 0, y, 0);
}

function codeLabel(c, title = '') {
  return c.own({
    roughness: 0.77,
    map: canvasTex(title ? 768 : 192, 192, (g, w, h) => {
      const rnd = lcg(37);
      g.fillStyle = '#cccdca';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#202124';
      for (let i = 0; i < 28; i++)
        for (let j = 0; j < 28; j++) if (rnd() > 0.51 || !i || j === 27) g.fillRect(w - 180 + i * 6, 12 + j * 6, 6, 6);
      if (title) {
        g.font = 'bold 40px sans-serif';
        g.fillText(title, 20, 55, 535);
        for (let i = 20; i < 545; i += 5) g.fillRect(i, 74, 1 + rnd() * 4, 63);
        g.font = '25px monospace';
        g.fillText('F7F   04    REV A    12V', 20, 170);
      }
    }),
  });
}
export const BUILD = {
  housing(c) {
    c.mesh(cadGeo('shell'), c.own({ color: 0x1f1f20, roughness: 0.55, side: DS }));
    c.hex(14.6, 11.1, 0, 1.05, 7.1, 'z', 0x0e0e0f);
    c.hex(12, 7.6, 0, -7.16, 2.2, 'y', 0x0e0e0f);
  },
  faceplate(c) {
    c.mesh(cadGeo('faceplate'), c.own({ color: 0x1f1f20, roughness: 0.85, side: DS }));
    c.mesh(cadGeo('faceplateInner'), c.own({ color: 0x1a1a1b, roughness: 0.7, side: DS }));
  },
  portCover(c) {
    c.mesh(cadGeo('portCover'), c.own({ color: 0x1f1f20, roughness: 0.8, side: DS }));
    c.cyl(0.09, 0.02, c.own({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: 1.2 }, true), FP.led, FP.y, 8.385, 'z', 16);
  },
  button(c) {
    c.mesh(cadGeo('button'), c.own({ color: 0x1f1f20, roughness: 0.5, side: DS }));
    c.cyl(0.16, 1.05, 'plastic', FP.power, -6.485, 7.55, 'z', 20);
  },
  feet(c, part) {
    // четыре ножки крутятся по отдельности, каждая вокруг своего винта
    const all = cadGeo('foot').toNonIndexed(),
      P = all.getAttribute('position'),
      mat = c.own({ ...RUB, side: DS });
    part.spin = [];
    for (const [x, z] of [
      [5.6, -5.25],
      [-5.6, -5.25],
      [5.6, 4.755],
      [-5.6, 4.755],
    ]) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.userData.keep = true;
      c.g.add(g);
      const pos = [];
      for (let i = 0; i < P.count; i += 3)
        if (Math.sign(P.getX(i)) === Math.sign(x) && Math.sign(P.getZ(i)) === Math.sign(z))
          for (let k = 0; k < 3; k++) pos.push(P.getX(i + k) - x, P.getY(i + k), P.getZ(i + k) - z);
      const G = new THREE.BufferGeometry();
      G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      G.computeVertexNormals();
      c.mesh(G, mat, 0, 0, 0, g);
      c.cyl(0.11, 0.75, 'screw', 0, -7.05, 0, 'y', 14, g);
      c.cyl(0.2, 0.03, 'screw', 0, -7.7, 0, 'y', 18, g);
      const s = c.mesh(torx, 'hole', 0, -7.72, 0, g);
      s.rotation.x = Math.PI / 2;
      part.spin.push({ g, at: g.position.clone(), ax: V([0, -1, 0]), q: new THREE.Quaternion(), len: 0.6 });
    }
  },
  backPanel(c) {
    c.mesh(cadGeo('backPanel'), c.own({ color: 0x1f1f20, roughness: 0.55, side: DS }));
    const S = 12.4;
    c.hex(S, S, 0, 0.9, -7.55, '-z', 0x121213, (x, y) => Math.hypot(x, y) < 5.95 && y > -5.75, 0.64, 0.27);
    c.box(3.5, 0.92, 0.05, c.own({ color: 0x101011, roughness: 0.55 }), 0, 1, -7.57);
    c.plane(
      3.5,
      0.92,
      c.own({
        map: canvasTex(700, 184, (g) => {
          g.fillStyle = '#101011';
          g.fillRect(0, 0, 700, 184);
          g.fillStyle = '#b9babc';
          g.textBaseline = 'alphabetic';
          g.textAlign = 'center';
          g.font = '700 128px Helvetica, Arial, sans-serif';
          [
            ['V', 85],
            ['A', 212],
            ['L', 338],
            ['V', 458],
          ].forEach(([t, x]) => g.fillText(t, x, 138));
          g.font = '700 84px Helvetica, Arial, sans-serif';
          g.fillText('E', 575, 106);
        }),
        roughness: 0.5,
      }),
      0,
      1,
      -7.605,
      '-z',
    );
  },
  rearCover(c) {
    c.slabXY(
      [
        [-7.05, -4.25],
        [-6.29, -4.25],
        [-6.29, -3.4],
        [-6.45, -3.4],
        [-6.45, -2.95],
        [-5.75, -2.95],
        [-5.75, -2.2],
        [-7.05, -2.2],
      ],
      -6.86,
      -6.8,
      'steel',
      [disc(-6.62, -3.86, 0.12)],
    );
  },
  rearBoard(c) {
    const a0 = Math.atan2(-2.2 - 1.05, -5.69),
      a1 = Math.atan2(-5.2 - 1.05, -1.95);
    c.slabXY(
      [
        [-7.1, -6.8],
        [-1.95, -6.8],
        [-1.95, -5.2],
        [0, 1.05, 'arc', 6.55, a1 + Math.PI * 2, a0 + Math.PI * 2, true],
        [-7.1, -2.2],
      ],
      -6.62,
      -6.5,
      'pcb',
    );
    const edge = [
      [-7.04, -2.27],
      [-7.04, -6.73],
      [-2.02, -6.73],
      [-2.02, -5.34],
    ];
    for (let i = 1; i < edge.length; i++) {
      const [a, b] = edge[i - 1],
        [x, y] = edge[i];
      c.box(Math.abs(a - x) + 0.04, Math.abs(b - y) + 0.04, 0.008, 'rim', (x + a) / 2, (y + b) / 2, -6.626);
    }
    for (const [x, y, n] of [
      [-4.69, -5.34, 6],
      [-6.92, -5.96, 9],
      [-5.94, -4.07, 7],
      [-6.81, -3.19, 5],
    ]) {
      for (let j = 0; j < n; j++) {
        c.box(0.075, 0.15, 0.024, 'tin', x + j * 0.115, y, -6.635);
        c.box(0.08, 0.089, 0.034, 'chip', x + j * 0.115, y, -6.639);
      }
    }
    c.box(0.85, 0.16, 0.016, 'tin', -6.35, -2.54, -6.731);
    c.ring(0.12, 0.29, 0.02, 'rim', -4.4, -6.15, -6.635, 'z');
    c.plane(0.45, 0.45, codeLabel(c), -6.43, -4.03, -6.631, '-z');
    for (let i = 0; i < 12; i++) c.box(0.065, 0.12, 0.032, 'tin', -6.94 + i * 0.103, -6.69, -6.637);
    for (const [x, y, w, h] of REAR.usbA) c.usb(x, y, w, h, -6.62, OUT);
    c.usb(...REAR.usbC, -6.62, OUT, null);
    const [x, y, w, h] = REAR.eth;
    c.usb(x, y, w, h, -6.62, OUT);
    for (const k of [-1, 1]) c.box(0.2, 0.13, 0.08, k > 0 ? 'pcbGreen' : 'brass', x + k * 0.45, y - 0.42, OUT + 0.035);
    c.cyl(0.3, 0.55, 'steel', -6.62, -5.5, -6.9, 'z', 24);
    c.box(1.0, 0.5, 0.1, 'chip', -6.35, -2.55, -6.67);
    c.box(0.5, 0.5, 0.06, 'chip', -4.2, -4.9, -6.65);
  },
  fan(c, part) {
    const [cx, cy, cz] = FAN_C,
      R = 6.18,
      ang = Math.asin((1.5 - cy) / R);
    const hole = disc(cx, cy, 5.85);
    hole.length = 0;
    for (let i = 0; i < 64; i++) hole.push([cx + 5.85 * Math.cos((i / 32) * Math.PI), cy + 5.85 * Math.sin((i / 32) * Math.PI)]);
    c.slabXY(
      [
        [7.2, 5.61],
        [5.01, 5.61],
        [5.01, 6.95],
        [-5.01, 6.95],
        [-5.01, 5.61],
        [-7.2, 5.61],
        [-7.2, 3],
        [-6.55, 3],
        [-6.55, 2.04],
        [-7.2, 2.04],
        [-7.2, 1.5],
        [cx, cy, 'arc', R, Math.PI - ang, Math.PI * 2 + ang, false],
        [7.2, 1.5],
      ],
      -5.09,
      -4.95,
      'plastic',
      [hole],
    );
    c.ring(5.85, 5.95, 2.03, 'plastic', 0, cy, -6.105, 'z');
    c.ring(5.85, 6.02, 0.065, 'rib', 0, cy, -7.085, 'z');
    for (const k of [-1, 1]) {
      c.box(0.1, 2.6, 2, 'plastic', k * 7.14, 4.3, -6.09);
      c.box(0.1, 1.5, 2, 'plastic', k * 6.48, 2.25, -6.09);
      for (const y of [1.56, 3.06, 3.84, 5.12, 5.56]) {
        const a = Math.sqrt(5.92 ** 2 - (y - cy) ** 2);
        c.box(7.1 - a, 0.085, 1.98, 'rib', (k * (7.1 + a)) / 2, y, -6.08);
      }
      for (const x of [3.9, 4.96]) {
        const b = cy + Math.sqrt(Math.max(0, 5.92 ** 2 - x * x));
        c.box(0.08, 6.91 - b, 1.97, 'plastic', k * x, (b + 6.91) / 2, -6.075);
      }
    }
    for (const [x, y] of [
      [4.76, 6.7],
      [-6.31, 2.55],
    ]) {
      c.cyl(0.22, 2, 'plastic', x, y, -6.06, 'z');
      c.ring(0.11, 0.18, 0.05, 'brass', x, y, -7.075, 'z');
      c.cyl(0.11, 0.02, 'hole', x, y, -7.07, 'z');
    }
    // Винты входят в выступы корпуса через открытые пазы кожуха.
    for (const [x, y, k] of [
      [5.4, 6.7, 1],
      [-7, 2.55, -1],
    ]) {
      for (const d of [-1, 1]) c.box(0.76, 0.085, 0.07, 'rib', x - k * 0.23, y + d * 0.19, -7.015);
    }
    c.box(10, 0.1, 2.05, 'plastic', 0, 6.9, -6.07);
    c.plane(0.87, 0.87, codeLabel(c), -6.52, 4.98, -7.115, '-z');
    c.box(0.95, 0.95, 0.08, 'plastic', -6.52, 4.98, -7.066);
    c.box(9.4, 0.08, 0.47, 'foam', 0, 6.94, -4.61);
    // юбка кожуха вокруг рёбер радиатора
    c.bb(-5, 5, 6.5, 6.61, -4.95, -2.4, 'plastic');
    for (const x of [-6.31, 6.91]) {
      c.box(0.13, 5.4, 2.55, 'plastic', x, 2.9, -3.675);
      for (const y of [0.28, 1.7, 3.4, 5.1, 5.55]) c.box(0.35, 0.09, 2.55, 'rib', x + Math.sign(x) * 0.1, y, -3.675);
      for (const z of [-4.87, -3.64, -2.47]) c.box(0.35, 5.4, 0.09, 'rib', x + Math.sign(x) * 0.1, 2.9, z);
    }
    for (const x of [-4.95, -4.7, -3.1, -1.55, 0, 1.55, 3.1, 4.7, 4.95]) c.box(0.09, 0.34, 2.53, 'rib', x, 6.78, -3.675);
    for (const z of [-4.9, -3.68, -2.46]) c.box(10, 0.34, 0.09, 'plastic', 0, 6.78, z);
    c.box(3.5, 0.06, 1.07, 'plastic', -3.2, 6.91, -2.99);
    c.plane(3.45, 1, codeLabel(c, 'DELTA   DC BRUSHLESS'), -3.2, 6.945, -2.99, 'y');
    // лапы под винты
    c.slabXY(
      [
        [6.81, -5.4],
        [5.9, -5.62],
        [4.7, -4.95],
        [3.6, -4.95],
        [3.6, -5.2],
        [3.1, -4.65],
        [5.35, -2.65],
        [5.9, -3.3],
      ],
      -5.22,
      -4.95,
      'plastic',
      [disc(4.23, -4.62, 0.13)],
    );
    c.slabXY(
      [
        [-6.35, -5.0],
        [-5.55, -5.0],
        [-4.6, -3.55],
        [-5.3, -2.7],
        [-6.35, -3.2],
      ],
      -5.22,
      -4.95,
      'plastic',
      [disc(-5.96, -4.65, 0.13)],
    );
    for (const [x, y] of [
      [4.23, -4.62],
      [-5.96, -4.65],
    ])
      c.ring(0.13, 0.32, 0.12, 'rib', x, y, -5.21, 'z');
    for (let i = 0; i < 4; i++)
      c.mesh(
        new THREE.TubeGeometry(
          smooth([
            [-1.9, 0.28 + i * 0.08, -7.08],
            [-3, -0.1 + i * 0.08, -7.09],
            [-5.22, -0.97 + i * 0.08, -7.08],
            [-6.55, -1.14 + i * 0.08, -6.6],
          ]),
          24,
          0.037,
          6,
        ),
        'rib',
      );
    c.box(0.22, 0.58, 0.15, 'plastic', -5.46, -0.93, -7.09);
    c.cyl(2.28, 0.2, 'plastic', cx, cy, -7.0, 'z', 48);
    for (let i = 0; i < 5; i++) {
      // изогнутые опоры
      const a = 0.35 + (i * Math.PI * 2) / 5,
        P = [];
      for (let k = 0; k <= 10; k++) {
        const r = 2.15 + k * 0.38,
          t = a + 0.055 * k - 0.0017 * k * k;
        P.push([cx + r * Math.cos(t), cy + r * Math.sin(t), -7.0]);
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(V)), 24, 0.105, 8);
      c.mesh(g, 'plastic');
    }
    const rotor = new THREE.Group();
    rotor.position.set(cx, cy, cz);
    c.g.add(rotor);
    part.rotor = rotor;
    c.cyl(2.2, 1.5, 'blade', 0, 0, 0.1, 'z', 48, rotor);
    c.cyl(2.13, 0.04, 'blade', 0, 0, 0.87, 'z', 40, rotor);
    // лопасть: передняя (к радиатору) кромка идёт первой, поэтому воздух уходит назад
    const NR = 10,
      NT = 8,
      pos = [],
      idx = [];
    for (let i = 0; i <= NR; i++)
      for (let j = 0; j <= NT; j++) {
        const r = 2.1 + ((3.64 - 0.21 * Math.pow((2 * j) / NT - 1, 6)) * i) / NR,
          t = j / NT,
          th = 0.58 * Math.pow(i / NR, 1.7) + t * (0.94 - (0.23 * i) / NR) - 0.13 * Math.sin(Math.PI * t);
        pos.push(r * Math.cos(th), r * Math.sin(th), 0.72 - 1.4 * t + 0.16 * Math.sin(t * Math.PI));
      }
    for (let i = 0; i < NR; i++)
      for (let j = 0; j < NT; j++) {
        const a = i * (NT + 1) + j,
          b = a + NT + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bg.setIndex(idx);
    bg.computeVertexNormals();
    for (let i = 0; i < 7; i++) c.mesh(bg, 'blade', 0, 0, 0, rotor).rotation.z = (i * Math.PI * 2) / 7;
    // кабель: ступица → зажим справа внизу → левый бок радиатора → разъём
    const plug = c.box(0.42, 0.55, 0.62, 'chip', 0, 0, 0);
    c.rope(
      [
        [-7.12, -1.75, 2.8],
        [-7.1, -0.6, 2.75],
        [-6.85, 0.05, 2.2],
        [-6.76, -0.1, 0.4],
        [-6.76, -0.35, -2.6],
        [-6.95, -0.8, -5.2],
        [-6.6, -1.05, -6.6],
        [-5.2, -0.85, -7.0],
        [-2, 0.3, -7.0],
      ],
      0.1,
      'cable',
      [
        {
          step: 'fanPlug',
          end: 0,
          hold: [-6.76, -0.35, -2.6],
          path: [
            [-7.14, -1.1, 2.85],
            [-7.35, -0.5, 3.0],
            [-8.0, 0.2, 3.0],
            [-8.7, 0.6, 2.8],
          ],
          exit: [0.1, 0.55, -0.85],
          rot: [-25, -15, -20],
          rock: 1,
        },
      ],
      plug,
      [-7.12, -1.98, 2.8],
    );
  },
  heatsink(c) {
    const y0 = -2.215,
      y1 = -1.66;
    const ears = [
        [5.86, 6.37],
        [-6.6, 6.36],
        [6.47, -4.47],
        [-6.47, -4.3],
      ],
      posts = [
        [6.1, 3.21],
        [1.07, -1.69],
        [6.12, -1.67],
        [1.12, 3.21],
        [-5.43, -1.69],
        [-5.43, 0.4],
      ];
    c.slabXZ(
      plateOutline,
      y0,
      y1,
      'plate',
      [...ears, ...posts].map(([x, z]) => disc(x, z, 0.125)),
    );
    for (const [x, z] of ears) c.ring(0.13, 0.31, 0.08, 'alu', x, y1 + 0.04, z);
    for (const [x, z] of posts) c.ring(0.13, 0.27, 0.15, 'tin', x, y0 - 0.075, z);
    for (const x of [-6.86, 6.86])
      for (const z of [-2.7, 4.7]) {
        c.box(0.5, 0.1, 0.68, 'steel', x, y1 + 0.05, z);
        c.box(0.08, 0.38, 0.67, 'tin', x, y1 + 0.19, z);
      }
    c.bb(1.72, 5.12, y0 - 0.004, y0 + 0.05, -1.1, 2.5, 'copper');
    c.bb(-4.1, -0.6, y0 - 0.004, y0 + 0.05, -1.6, 1.4, 'copper');
    // основной пакет рёбер и более низкая ступень справа
    const fins = [];
    const fin = (x, top, z0, z1) => {
      for (const [a, b] of [
        [z0, -2.53],
        [-2.3, 0.08],
        [0.31, 2.68],
        [2.93, z1],
      ]) {
        c.box(0.125, 0.034, b - a, 'alu', x + 0.045, top, (a + b) / 2);
        c.box(0.03, 0.095, b - a, 'tin', x + 0.095, top - 0.047, (a + b) / 2);
      }
      for (const y of [-0.85, 1.85, top - 0.67]) c.box(0.18, 0.14, 0.04, 'alu', x + 0.074, y, z1);
      const g = new THREE.BoxGeometry(0.033, top - y1, z1 - z0, 1, 8, 10);
      g.translate(x, (top + y1) / 2, (z0 + z1) / 2);
      const p = g.getAttribute('position'),
        n = g.getAttribute('normal'),
        col = [];
      for (let i = 0; i < p.count; i++) {
        const e = Math.min(top - p.getY(i), p.getZ(i) - z0, z1 - p.getZ(i)),
          k = Math.abs(n.getX(i)) > 0.5 ? 0.31 * Math.exp(-e * 2) + 0.025 : p.getZ(i) < -3 ? 0.48 : 0.87;
        col.push(k, k, k);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      fins.push(g);
    };
    for (let i = 0; i <= 47; i++) fin(-5.9 + i * 0.213, 6.3, -3.7, 5.35);
    for (let i = 0; i <= 10; i++) fin(4.36 + i * 0.218, 5.35, -3.35, 5.35);
    c.mesh(mergeGeometries(fins), c.own({ ...LIB.alu, vertexColors: true })).userData.keep = true;
    for (const z of [-2.4, 0.2, 2.8]) {
      c.box(10.0, 0.06, 0.12, 'alu', -0.9, 6.32, z);
      c.box(2.3, 0.06, 0.12, 'alu', 5.48, 5.37, z);
    }
    // чёрные боковины с вырезами под трубки
    const side = (x, top, win) => {
      const g = new THREE.ExtrudeGeometry(
        (() => {
          const s = shape(rect(-5.35, x < 0 ? 3.6 : 3.3, y1 + 0.02, top));
          win.forEach((w) => s.holes.push(path(w)));
          return s;
        })(),
        { depth: 0.05, bevelEnabled: false },
      );
      g.rotateY(Math.PI / 2);
      c.mesh(g, 'metalBlack', x, 0, 0);
    };
    side(-5.98, 6.3, [
      [
        [0.05, -1.6],
        [0.9, -1.6],
        [1.65, 3.75],
        [0.75, 3.75],
      ],
      [
        [-1.9, -1.6],
        [-1.0, -1.6],
        [-1.5, 3.75],
        [-2.4, 3.75],
      ],
    ]);
    side(6.63, 5.35, [
      [
        [-2.4, -1.6],
        [-1.6, -1.6],
        [-2.9, 2.0],
        [-3.8, 2.0],
      ],
      [
        [-0.75, -1.6],
        [0.15, -1.6],
        [0.05, 1.6],
        [-0.8, 1.6],
      ],
    ]);
    c.plane(3.4, 0.77, codeLabel(c, 'F7F   THERMAL MODULE'), -5.985, 5.56, 1.28, '-x');
    for (const [x, y] of [
      [-5.99, 6.21],
      [6.7, 5.27],
    ])
      c.box(0.08, 0.13, 8.55, 'rib', x, y, 1);
    const pipe = (geo) => {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < -1.62) p.setY(i, -1.62 + (p.getY(i) + 1.62) * 0.73);
      geo.computeVertexNormals();
      c.mesh(geo, 'copper');
    };
    for (const [za, zb, top] of [
      [-0.44, -1.2, 4.75],
      [1.42, 1.95, 4.4],
    ])
      pipe(
        new THREE.TubeGeometry(
          smooth([
            [-1.6, -1.9, za],
            [-5.4, -1.9, za],
            [-6.05, -1.6, za],
            [-6.2, -0.8, za * 0.9 + zb * 0.1],
            [-6.2, top - 1.6, zb],
            [-6.0, top - 0.5, zb],
            [-5.2, top, zb],
            [3.7, top, zb],
          ]),
          120,
          0.29,
          18,
        ),
      );
    for (const [za, zb, top] of [
      [2.0, 3.3, 3.0],
      [0.3, 0.4, 2.3],
    ])
      pipe(
        new THREE.TubeGeometry(
          smooth([
            [2.4, -1.9, za],
            [6.1, -1.9, za],
            [6.72, -1.6, za],
            [6.85, -0.8, za * 0.8 + zb * 0.2],
            [6.85, top - 1.4, zb],
            [6.65, top - 0.45, zb],
            [5.9, top, zb],
            [-5.4, top, zb],
          ]),
          120,
          0.29,
          18,
        ),
      );
  },
  thermal(c, part) {
    // паста рвётся пополам: часть остаётся на радиаторе, часть уходит с платой
    const put = (g, y, h) => {
      const p = c.box(1.5, h, 1.3, 'paste', 3.42, y - 0.005, 0.62, g);
      p.rotation.y = Math.PI / 4;
      c.box(1.75, h, 1.1, 'paste', -2.3, y - 0.005, -0.36, g);
      for (const [x, z] of VRAM) c.box(1.25, h * 2, 1.2, 'putty', x, y - (y > -2.23 ? 0.02 : 0.05), z, g);
      for (let i = 0; i < 9; i++) c.box(0.62, h * 1.6, 0.62, 'putty', 4.81 - i * 0.826, y - (y > -2.23 ? 0.015 : 0.035), -2.85, g);
    };
    put(c.g, -2.224, 0.012);
    const t = new THREE.Group();
    t.userData.keep = true;
    c.g.add(t);
    part.twin = t;
    put(t, -2.238, 0.012);
  },
  bracket(c) {
    const y0 = -2.76,
      y1 = -2.66,
      s = 'steel';
    c.slabXZ(rect(1.72, 5.2, -0.92, 2.35), y0, y1, s, [rect(2.19, 4.72, -0.44, 1.87)]);
    c.slabXZ(rect(-4.72, 1.72, -1.95, 0.92), y0, y1, s, [rect(-3.86, -0.78, -1.43, 0.44), rect(-0.18, 1.36, -1.4, 0.4)]);
    const arm = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0),
        o = c.box(L, y1 - y0, 0.5, s, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      o.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    };
    arm(1.43, 0.65, 1.98, 2.14);
    arm(4.95, 2.1, 6.1, 3.21);
    arm(4.95, -0.7, 6.12, -1.67);
    arm(1.95, 2.1, 1.12, 3.21);
    arm(-4.6, -1.69, -5.43, -1.69);
    arm(-4.6, 0.4, -5.43, 0.4);
    for (const [x, z] of [
      [6.1, 3.21],
      [1.07, -1.69],
      [6.12, -1.67],
      [1.12, 3.21],
      [-5.43, -1.69],
      [-5.43, 0.4],
    ]) {
      c.ring(0.17, 0.42, 0.1, s, x, (y0 + y1) / 2, z);
      c.ring(0.2, 0.31, 0.07, 'rim', x, -2.791, z);
      for (let j = 0; j < 3; j++) c.ring(0.19, 0.234, 0.024, j === 1 ? 'pcbGreen' : 'brass', x, -2.84 - j * 0.035, z);
    }
    [
      [4.98, 1.91],
      [1.64, -1.38],
      [4.95, -0.74],
      [1.96, 1.96],
      [-4.44, -1.69],
      [-4.44, 0.54],
    ].forEach(([x, z], i) => {
      c.plane(
        0.31,
        0.34,
        c.own({
          map: canvasTex(64, 64, (g) => {
            g.fillStyle = '#424549';
            g.font = 'bold 58px sans-serif';
            g.fillText(i + 1, 15, 54);
          }),
          transparent: true,
        }),
        x,
        -2.765,
        z,
        '-y',
      );
    });
    c.plane(2.64, 0.42, codeLabel(c, 'F7F   A1'), -2.25, -2.77, 0.677, '-y');
  },
  frontCover(c) {
    c.slabXY(
      [
        [-6.5, -3.45],
        [-5.7, -3.45],
        [-5.7, -4.05],
        [-4.35, -4.05],
        [-4.35, -3.75],
        [-2.05, -3.75],
        [-2.05, -3.85],
        [-1.25, -3.85],
        [-1.25, -3.15],
        [-2.0, -3.15],
        [-2.0, -2.75],
        [-4.2, -2.75],
        [-4.2, -3.2],
        [-5.6, -3.2],
        [-5.6, -2.8],
        [-6.5, -2.8],
      ],
      6.86,
      6.93,
      'metalBlack',
      [disc(-1.62, -3.5, 0.12), disc(-6.1, -3.1, 0.12)],
    );
  },
  microsd(c) {
    c.slabXZ(
      [
        [-1.5, 6.05],
        [1.5, 6.05],
        [1.5, 6.8],
        [0.7, 6.8],
        [0.7, 8.05],
        [-0.7, 8.05],
        [-0.7, 6.8],
        [-1.5, 6.8],
      ],
      -6.56,
      -6.46,
      'pcb',
      [disc(1.15, 6.42, 0.12), disc(-1.15, 6.42, 0.12)],
    );
    for (let i = 0; i < 8; i++) c.box(0.064, 0.026, 0.25, 'gold', -0.48 + i * 0.134, -6.58, 6.49);
    for (const x of [-0.48, 0.48]) c.box(0.14, 0.025, 0.5, 'tin', x, -6.78, 7.41);
    c.box(1.3, 0.2, 1.5, 'steel', 0, -6.67, 7.44);
    c.box(1.12, 0.07, 0.02, 'hole', 0, FP.sdY, 8.2);
    c.box(1.1, 0.16, 0.24, 'chip', 0, -6.38, 6.25);
  },
  frontBoard(c) {
    c.slabXY(
      [
        [-7.05, -6.95],
        [-1.87, -6.95],
        [-1.87, -6.16],
        [2.5, -6.16],
        [2.5, -6.95],
        [7.1, -6.95],
        [7.1, -2.82],
        [6.5, -2.82],
        [5.87, -4.2],
        [-1.22, -4.2],
        [-1.22, -2.82],
        [-6.7, -2.82],
        [-7.05, -3.2],
      ],
      6.47,
      6.59,
      'pcb',
      [
        disc(-4.6, -6.48, 0.13),
        disc(4.75, -6.48, 0.13),
        disc(6.73, -3.1, 0.13),
        disc(-6.1, -3.1, 0.13),
        ...[-6, -1.2, 3, 6].flatMap((x) => [-5.65, -4.56].map((y) => disc(x, y, 0.145))),
      ],
    );
    for (const [x, y] of [
      [-4.6, -6.48],
      [4.75, -6.48],
      [6.73, -3.1],
      [-6.1, -3.1],
    ])
      c.ring(0.13, 0.29, 0.012, 'rim', x, y, 6.597, 'z');
    for (const x of [-5.55, -4.74, -3.76, -2.94, -1.62, 2.93, 4.13, 5.27, 6.38]) {
      c.ring(0.09, 0.15, 0.01, 'rim', x, -4.93, 6.461, 'z');
      for (let j = 0; j < 4; j++) c.box(0.079, 0.14, 0.04, 'tin', x + j * 0.108, -5.78, 6.445);
    }
    for (const x of FP.usb) for (const k of [-1, 1]) c.box(0.14, 0.42, 0.05, 'tin', x + k * 0.5, FP.y, 6.447);
    for (const x of FP.usb) c.usb(x, FP.y, 1.32, 0.58, 6.59, 8.25, 'usbBlue');
    c.box(0.55, 0.55, 0.22, 'steel', FP.power - 0.1, -6.485, 6.7);
    c.cyl(0.16, 0.14, 'white', FP.power, -6.485, 6.86, 'z', 20);
    c.box(0.2, 0.14, 0.06, 'white', FP.led, FP.y, 6.62);
    c.box(13.4, 0.42, 0.012, 'white', 0, -5.36, 6.597);
    for (let i = 0; i < 17; i++) c.box(0.2, 0.16, 0.04, 'gold', -6.6 + i * 0.825, -5.38, 6.61);
    for (const x of [-2.4, -3.05, -3.7]) {
      c.box(0.3, 0.3, 0.05, 'gold', x, -3.1, 6.615);
      c.cyl(0.09, 0.08, 'gold', x, -3.1, 6.67, 'z', 14);
    }
    c.box(1.0, 0.42, 0.09, 'chip', -5.1, -3.7, 6.63);
    c.cyl(0.2, 0.22, 'steel', -1.62, -3.5, 6.7, 'z', 20);
    c.cyl(0.2, 0.2, 'steel', -6.1, -3.1, 6.7, 'z', 20);
    for (let i = 0; i < 10; i++) c.box(0.03, 0.3, 0.03, 'gold', -0.45 + i * 0.1, -6.25, 6.38);
  },
  lightbar(c, part) {
    part.leds = [];
    const w = 13.46 / 17;
    c.mesh(new THREE.BoxGeometry(13.46, 1.65, 0.18, 48, 1, 1), c.own({ color: 0xb2b4b8, roughness: 0.55 }), 0, -5.125, 6.75);
    // мягкая полоса: заглушки выходят по одной, начиная с края у USB
    let was = -1;
    part.tick = (d) => {
      const u = d('lightbar');
      if (u === was) return;
      was = u;
      const a = Math.min(1, u / 0.7),
        b = 1 - ss(0.7, 0.95, u),
        xf = -7 + 14 * a;
      for (const m of part.meshes) {
        const P = m.geometry.getAttribute('position'),
          B = (m.userData.base ||= P.array.slice());
        for (let i = 0; i < P.count; i++) {
          const g = Math.max(0, xf - B[i * 3] - m.position.x);
          P.setZ(i, B[i * 3 + 2] + b * Math.min(0.02 * g * g, 0.45 * g));
        }
        P.needsUpdate = true;
        m.geometry.computeVertexNormals();
        m.geometry.boundingSphere = m.geometry.boundingBox = null;
      }
    };
    for (let i = 0; i < 17; i++) {
      const m = c.own({ color: 0xbfc1c5, emissive: 0xeef3ff, emissiveIntensity: 0.03, roughness: 0.45 }, true);
      c.box(w - 0.004, 0.22, 0.68, m, -6.73 + (i + 0.5) * w, -5.395, 7.17);
      part.leds.push(m);
    }
    for (const x of [-6, -1.2, 3, 6]) for (const y of [-5.65, -4.56]) c.cyl(0.09, 0.5, 'white', x, y, 6.45, 'z', 12);
  },
  wifi(c) {
    c.box(1.85, 2.0, 0.2, 'steel', -3.04, -3.98, 6.36);
    c.plane(
      1.3,
      0.65,
      c.own({
        map: sticker([
          ['WLAN', 90, 700],
          ['Wi-Fi 6E / BT', 46],
        ]),
        roughness: 0.7,
      }),
      -3.04,
      -3.98,
      6.255,
      '-z',
    );
  },
  hdmiCover(c) {
    c.bb(6.22, 6.74, -6.74, -6.69, -6.1, -3.05, 'steel');
  },
  hdmiBoard(c) {
    c.slabXZ(
      [
        [6.9, -7.45],
        [1.85, -7.45],
        [1.85, -5.8],
        [4.03, -5.8],
        [4.03, -3.4],
        [4.6, -2.75],
        [6.9, -2.55],
      ],
      -6.65,
      -6.55,
      'pcb',
      [disc(5.6, -5.25, 0.36), disc(4.09, -6.67, 0.12), disc(6.48, -5.87, 0.12), disc(6.48, -3.3, 0.12)],
    );
    for (const p of [REAR.dp, REAR.hdmi]) c.usb(...p, -6.4, OUT);
    c.box(0.42, 0.05, 1.0, 'chip', 6.55, -6.675, -4.55);
    c.box(0.7, 0.06, 0.7, 'chip', 4.9, -6.52, -4.2);
    c.plane(0.57, 0.57, codeLabel(c), 4.75, -6.657, -4, '-y');
    for (const [x, z, n] of [
      [4.4, -4.52, 6],
      [4.52, -3.28, 9],
      [2.14, -6.02, 11],
      [5.08, -6.86, 9],
    ]) {
      for (let i = 0; i < n; i++) {
        c.box(0.072, 0.02, 0.14, 'tin', x + i * 0.12, -6.664, z);
        c.box(0.078, 0.032, 0.076, 'chip', x + i * 0.12, -6.67, z);
      }
    }
    c.box(0.23, 0.012, 0.5, 'tin', 6.56, -6.706, -4.55);
    const edge = [
      [6.84, -7.39],
      [1.91, -7.39],
      [1.91, -5.86],
      [4.09, -5.86],
      [4.09, -3.44],
      [4.64, -2.81],
      [6.84, -2.61],
    ];
    edge.forEach(([x, z], i) => {
      const [a, b] = edge[(i + 1) % edge.length];
      c.box(Math.hypot(a - x, b - z), 0.008, 0.06, 'rim', (a + x) / 2, -6.655, (b + z) / 2).rotation.y = -Math.atan2(b - z, a - x);
    });
    for (const [x, z, r] of [
      [5.6, -5.25, 0.36],
      [4.09, -6.67, 0.12],
      [6.48, -5.87, 0.12],
      [6.48, -3.3, 0.12],
    ])
      c.ring(r, r + 0.09, 0.01, 'rim', x, -6.656, z);
    for (let i = 0; i < 13; i++) c.box(0.08, 0.026, 0.07, 'tin', 4.38 + i * 0.14, -6.666, -6.15);
    c.box(0.45, 0.045, 0.45, 'chip', 5.61, -6.68, -3.72);
  },
  ssd(c) {
    c.bb(-5.45, -2.45, -6.54, -6.46, -4.97, -2.96, 'pcbBlue');
    c.bb(-5.5, -5.25, -6.542, -6.458, -4.95, -3.1, 'gold');
    c.bb(-2.6, -2.41, -6.54, -6.46, -4.4, -3.76, 'gold');
    c.bb(-5.0, -2.75, -6.6, -6.54, -5.0, -3.1, 'chip');
    for (let i = 0; i < 27; i++) c.box(0.145, 0.008, 0.023, 'pcbBlue', -5.32, -6.547, -4.9 + i * 0.068);
    c.plane(0.65, 0.65, codeLabel(c), -4.45, -6.612, -4.29, '-y');
    const o = c.plane(
      2.1,
      1.75,
      c.own({
        map: sticker(
          [
            ['Kingston    512GB', 45, 700],
            ['M.2 2230   PCIe NVMe', 27],
            ['DC 3.3V    SSD', 24],
            ['S/N    F7F  2230', 21],
            ['PCIe Gen4  NVMe SSD', 19],
            ['||||| ||||| |||||||', 31],
          ],
          512,
          400,
        ),
        roughness: 0.7,
      }),
      -3.85,
      -6.604,
      -4.06,
      '-y',
    );
    o.rotation.z = Math.PI;
  },
  ssdCover(c) {
    c.bb(-6.86, -6.25, -6.49, -6.44, -5.95, -2.3, 'steel');
    c.bb(-6.3, -5.5, -6.49, -6.44, -2.95, -2.25, 'steel');
  },
  ssdBoard(c) {
    c.slabXZ(
      [
        [-6.88, -2.17],
        [-4.45, -2.17],
        [-4.45, -5.15],
        [-6.05, -5.15],
        [-6.05, -5.92],
        [-6.88, -5.92],
      ],
      -6.36,
      -6.26,
      'pcb',
      [disc(-6.5, -5.58, 0.12), disc(-5.83, -2.57, 0.12)],
    );
    for (const [x, z] of [
      [-6.5, -5.58],
      [-5.83, -2.57],
    ])
      c.ring(0.12, 0.27, 0.016, 'rim', x, -6.37, z);
    for (const x of [-6.82, -6.14]) c.box(0.045, 0.014, 3.5, 'rim', x, -6.37, -4.02);
    for (let j = 0; j < 16; j++) c.box(0.1, 0.026, 0.062, 'tin', -5.98, -6.38, -4.93 + j * 0.12);
    c.bb(-5.75, -5.52, -6.62, -6.36, -5.2, -2.92, 'chip');
    c.bb(-5.52, -5.2, -6.405, -6.36, -5.2, -2.92, 'chip');
    c.bb(-5.52, -5.35, -6.62, -6.58, -5.2, -2.92, 'chip');
    for (let i = 0; i < 33; i++) c.box(0.22, 0.018, 0.027, 'gold', -5.37, -6.415, -5.06 + i * 0.062);
    c.box(0.42, 0.06, 1.0, 'chip', -6.52, -6.39, -3.95);
    c.plane(0.5, 0.5, codeLabel(c), -4.8, -6.38, -2.5, '-y');
  },
  ram(c) {
    c.bb(-6.75, 0.2, -3.06, -2.98, 1.3, 4.3, 'pcbGreen');
    c.bb(-6.6, 0.05, -3.062, -2.978, 4.1, 4.3, 'gold');
    for (const x of [-6.05, -5.0, -1.6, -0.55]) for (const z of [1.95, 3.1]) c.box(0.85, 0.07, 1.0, 'chip', x, -3.09, z);
    for (let i = 0; i < 125; i++) c.box(0.014, 0.009, 0.2, 'pcbGreen', -6.52 + i * 0.052, -3.067, 4.19);
    for (const x of [-3.86, -3.28, -2.72]) c.box(0.39, 0.071, 0.41, 'chip', x, -3.093, 2.04);
    c.plane(0.78, 0.78, codeLabel(c), -1.79, -3.137, 3.16, '-y');
    c.plane(
      4.6,
      1.15,
      c.own({
        map: sticker(
          [
            ['16 GB DDR5-5600', 64, 700],
            ['SO-DIMM    PC5-5600   1Rx8', 36],
            ['||||| ||| |||||| ||| ||||| |||||', 42],
          ],
          1024,
          256,
        ),
        roughness: 0.7,
      }),
      -3.3,
      -3.13,
      3.15,
      '-y',
    );
  },
  psu(c) {
    const m = 'metalBlack';
    // верхний короб
    c.bb(-6.94, -6.87, -5.95, -3.57, -3.77, 5.94, m);
    c.bb(6.64, 6.72, -5.95, -2.62, -3.77, 5.94, m);
    c.hex(13.3, 2.7, 0, -4.1, 5.94, 'z', 0x111112);
    c.hex(13.3, 3.3, 0, -4.28, -3.77, '-z', 0x111112, (x, y) => y < 0.9 && y > -1.15 && Math.abs(x) < 4.6 - (0.9 - y) * 1.4);
    c.bb(-6.64, 6.64, -3.95, -3.88, -3.75, 5.9, 'plastic');
    for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) c.box(0.06, 0.3, 9.6, 'plastic', x, -3.74, 1.08);
    for (const z of [-1.4, 1.1, 3.6]) c.box(13.2, 0.3, 0.06, 'plastic', 0, -3.74, z);
    for (const [x, z] of [
      [5.86, 6.2],
      [-6.4, 6.2],
    ])
      c.bb(x - 0.45, x + 0.45, -2.72, -2.65, 5.9, 6.75, m);
    for (const [x, z] of [
      [6.3, -4.3],
      [-6.3, -4.2],
    ])
      c.bb(x - 0.4, x + 0.4, -2.72, -2.65, -4.7, -3.75, m);
    // начинка за решёткой
    c.rbox(3.2, 1.2, 2.6, 0.1, 'tape', -2.4, -4.7, -1.4);
    c.rbox(2.2, 1.1, 2.4, 0.1, 'tape', 2.6, -4.7, 3.6);
    for (const x of [0.6, 1.7]) c.cyl(0.5, 2.6, 'chip', x, -4.7, -2, 'z', 24);
    c.box(2.4, 1.1, 5, 'alu', -4.6, -4.7, 2.4);
    c.box(13, 0.1, 9.4, 'pcb', 0, -5.35, 1.1);
    // нижний поддон: глубокая передняя часть, полка сзади
    const slits = [
      [1.64, 4.15],
      [-1.2, 1.08],
      [-4.4, -1.74],
    ].map(([a, b]) => rect(a, b, 4.85, 5.75));
    c.slabXZ(rect(-6.98, 6.98, -2.07, 6.25), -5.52, -5.45, m, slits);
    c.bb(-6.98, 6.98, -6.02, -5.45, -2.11, -2.03, m);
    c.slabXZ(rect(-6.98, 6.98, -6.42, -2.07), -6.02, -5.95, m, [rect(-1.1, 1.1, -6.4, -5.7)]);
    c.bb(-7.03, -6.95, -6.3, -5.45, -4.9, 6.28, m);
    c.bb(-7.03, -6.95, -6.88, -6.3, -4.9, -4.6, m);
    c.bb(-7.03, -6.95, -6.88, -6.3, -3.3, 6.28, m);
    c.bb(6.95, 7.03, -6.88, -5.45, -2.4, 6.28, m);
    c.bb(6.95, 7.03, -6.5, -5.45, -7.4, -2.4, m);
    c.bb(-6.98, 6.98, -6.2, -5.45, 6.2, 6.28, m);
    c.bb(-6.98, -1.5, -6.88, -5.95, -6.46, -6.38, m);
    for (const x of [-1.15, 1.15]) c.bb(x - 0.32, x + 0.32, -6.44, -6.36, 6.05, 6.85, m);
    for (const x of [-5.6, 5.6])
      for (const z of [4.755, -5.25]) {
        c.cyl(z < 0 ? 0.235 : 0.28, 1.15, 'plastic', x, z > 0 ? -6.05 : -6.48, z, 'y', 20);
        c.cyl(0.14, 0.02, 'brass', x, z > 0 ? -6.635 : -7.06, z, 'y', 16);
      }
    c.cyl(0.24, 0.43, 'steel', -2.26, -6.235, -4.08, 'y', 6);
    for (const [x, z] of [
      [-6.5, -5.58],
      [-5.83, -2.57],
    ])
      c.cyl(0.2, 0.22, m, x, -6.13, z, 'y', 16);
    for (const [x, z] of [
      [4.09, -6.3],
      [6.48, -5.87],
      [6.48, -3.3],
    ])
      c.cyl(0.2, 0.5, m, x, -6.28, z, 'y', 16);
    for (const z of [-1.6, 3.96]) {
      c.box(12.7, 0.055, 0.085, 'rib', 0, -5.546, z);
      for (const x of [-6.23, 6.23]) {
        c.cyl(0.14, 0.055, 'tin', x, -5.569, z);
        c.cyl(0.07, 0.01, 'hole', x, -5.6, z, 'y', 6);
      }
    }
    for (const k of [-1, 1]) {
      for (const z of [-1.05, 2.26, 4.55]) c.box(0.045, 0.63, 0.18, 'rib', k * 6.91, -5.12, z);
      c.box(0.23, 0.085, 7.85, 'metalBlack', k * 6.82, -5.58, 2.16);
    }
    // разъём питания C8 и наклейка
    c.bb(-1.25, 1.25, -6.86, -5.32, -7.2, -5.9, 'plastic');
    for (const dx of [-0.405, 0.405]) {
      c.ring(0.313, 0.436, 0.59, 'plastic', dx, REAR.ac[1], -7.47, 'z');
      c.cyl(0.31, 0.03, 'hole', dx, REAR.ac[1], -7.22, 'z');
      c.cyl(0.09, 0.46, 'tin', dx, REAR.ac[1], -7.45, 'z', 18);
    }
    c.box(1.6, 0.06, 0.7, 'tape', 0, -5.28, -5.6);
    c.box(1.6, 0.12, 0.5, 'foam', 0, -6.92, -6.7);
    const o = c.plane(
      2.17,
      2.75,
      c.own({
        map: sticker(
          [
            ['Chicony', 58, 700],
            ['Power supply N24-300P1A', 28],
            ['100–240 V ~ 50–60 Hz', 28],
            ['12 V  25 A  300 W', 34, 700],
            ['CAUTION   DO NOT OPEN', 24],
            ['AC INPUT     DC OUTPUT', 20],
            ['|||||| |||| ||||||| ||| ||||', 32],
            ['F7F   SWITCHING SUPPLY', 19],
          ],
          440,
          560,
        ),
        roughness: 0.75,
      }),
      -0.72,
      -6.03,
      -4.5,
      '-y',
    );
    o.rotation.z = Math.PI;
    for (const x of [-6.86, 6.86]) c.box(0.18, 0.6, 1.4, 'foam', x + Math.sign(x) * 0.26, -6.3, 3.4);
    c.box(0.3, 0.5, 0.5, 'steel', 6.1, -4.2, -2.95);
  },
  motherboard(c) {
    c.slabXZ(mbOutline, BOT, TOP, 'pcb');
    mbFace(c, TOP + 0.004, mbTex(false));
    mbFace(c, BOT - 0.004, mbTex(true));
    const rnd = lcg(11),
      used = (x, z, t) =>
        t
          ? (x > 1.3 && z > -1.3 && z < 4.5) || (x < -0.4 && x > -4.3 && z > -1.8 && z < 1.1) || z < -2.2 || x < -6.3
          : (x < 0.7 && z > 1) || (z < 1.1 && z > -2.1 && x > -5.9) || (x > 1.4 && z < 3.6 && z > -2) || (z < -2.1 && x > -2.3);
    for (const t of [1, 0])
      for (let i = 0; i < 150; i++) {
        const x = -6.6 + rnd() * 13,
          z = -3.5 + rnd() * 9.1;
        if (used(x, z, t)) continue;
        c.box(0.1 + rnd() * 0.16, 0.05, 0.08 + rnd() * 0.1, rnd() > 0.45 ? 'chip' : 'brass', x, t ? TOP + 0.025 : BOT - 0.025, z);
      }
    for (const [x, z] of [
      [3.4, 4.9],
      [2.2, 4.9],
    ])
      c.box(0.6, 0.3, 0.55, 'choke', x, BOT - 0.15, z);
    c.box(0.6, 0.3, 0.6, 'choke', 5.7, BOT - 0.15, 4.75);
    c.box(0.6, 0.3, 0.6, 'choke', 6.6, BOT - 0.15, 4.1);
    c.box(0.75, 0.05, 0.75, 'chip', -6.24, TOP + 0.025, -0.6);
    c.box(0.55, 0.05, 0.55, 'chip', 4.75, TOP + 0.025, 5.2);
    c.box(0.55, 0.05, 0.55, 'chip', -2.9, TOP + 0.025, -3.2);
    c.box(1.2, 0.06, 0.5, 'chip', -5.0, TOP + 0.03, 6.4);
    c.box(0.5, 0.06, 1.1, 'chip', 6.87, TOP + 0.03, -1.92);
    c.box(0.5, 0.06, 1.1, 'chip', -6.8, TOP + 0.03, -2.04);
    c.box(1.2, 0.06, 0.5, 'chip', -6.3, TOP + 0.03, -4.6);
    for (const [x, z, n] of [
      [-6.43, 4.64, 32],
      [-6.43, 5.24, 32],
      [-4.11, 1.41, 17],
      [1.46, 5.22, 17],
      [-4.82, -2.21, 12],
    ]) {
      for (let i = 0; i < n; i++) {
        c.box(0.095, 0.027, 0.17, 'tin', x + i * 0.18, TOP + 0.014, z);
        c.box(0.1, 0.04, 0.084, 'chip', x + i * 0.18, TOP + 0.023, z);
      }
    }
    for (const [x, z] of [
      [-5.97, 2.66],
      [-4.87, 2.78],
      [0.57, 3.7],
      [5.81, -3.07],
    ])
      c.box(0.55, 0.057, 0.55, 'chip', x, TOP + 0.029, z);
    c.plane(0.59, 0.59, codeLabel(c), -5.97, TOP + 0.059, 2.66, 'y');
    c.cyl(0.12, 0.07, 'gold', 6.72, TOP + 0.035, 6.6, 'y', 16);
  },
  gpu(c) {
    c.box(3.5, 0.1, 3.6, 'substrate', 3.42, TOP + 0.05, 0.74);
    const s = c.box(2.35, 0.02, 2.35, 'pcbGreen', 3.42, TOP + 0.11, 0.7);
    s.rotation.y = Math.PI / 4;
    const d = c.box(1.6, 0.08, 1.4, 'die', 3.42, TOP + 0.155, 0.62);
    d.rotation.y = Math.PI / 4;
  },
  cpu(c) {
    c.box(3.5, 0.1, 2.55, 'substrate', -2.33, TOP + 0.05, -0.36);
    c.box(2.6, 0.02, 2.0, 'pcbBlue', -2.33, TOP + 0.11, -0.36);
    c.box(1.75, 0.08, 1.15, 'die', -2.3, TOP + 0.155, -0.36);
  },
  vram(c) {
    for (const [x, z] of VRAM) c.box(1.4, 0.12, 1.3, 'chip', x, TOP + 0.06, z);
  },
  vrm(c) {
    for (let i = 0; i < 9; i++) {
      c.rbox(0.66, 0.15, 0.66, 0.03, 'choke', 4.81 - i * 0.826, TOP + 0.075, -2.85);
      for (const k of [-1, 1]) c.box(0.064, 0.08, 0.49, 'tin', 4.81 - i * 0.826 + k * 0.335, TOP + 0.04, -2.85);
      c.box(0.45, 0.07, 0.36, 'chip', 4.81 - i * 0.826, TOP + 0.035, -3.48);
    }
  },
  ramSlot(c, part) {
    c.bb(-6.85, 0.3, -3.12, BOT, 4.36, 4.72, 'chip');
    c.bb(-6.85, 0.3, -2.93, BOT, 4.2, 4.36, 'chip');
    for (let i = 0; i < 125; i++)
      if (i !== 58)
        for (const z of [4.39, 5.12]) c.box(0.026, 0.018, 0.21, 'tin', -6.5 + i * 0.052, z < 5 ? -3.13 : -3.4, z < 5 ? 4.54 : z);
    c.bb(-6.85, 0.3, -3.38, BOT, 4.9, 5.72, 'chip');
    c.bb(-6.4, -0.15, -3.39, -3.37, 5.0, 5.12, 'brass');
    const arms = [-7.0, 0.45].map((x) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 5.3);
      g.userData.keep = true;
      c.g.add(g);
      c.bb(-0.05, 0.05, -3.12, BOT - 0.02, -3.1, 0.1, 'steel', g);
      c.bb(x < 0 ? -0.05 : -0.16, x < 0 ? 0.16 : 0.05, -3.13, -3.07, -3.1, -2.85, 'steel', g);
      return g;
    });
    // лапки пружинят: отводятся в стороны, планка поднимается, лапки возвращаются
    part.tick = (done) => {
      const t = done('ram'),
        k = ss(0, 0.12, t) * (1 - ss(0.42, 0.56, t));
      arms[0].rotation.y = 0.1 * k;
      arms[1].rotation.y = -0.1 * k;
    };
  },
  psuHeader(c) {
    for (const [x, z] of [
      [6.3, -2.62],
      [5.86, -3.2],
    ]) {
      const o = c.box(0.12, 0.62, 0.5, 'steel', x, BOT - 0.31, z);
      o.rotation.y = 0.6;
    }
  },
  fanHeader(c) {
    c.box(0.42, 0.3, 0.8, 'chip', -7.12, TOP + 0.15, 2.8);
    for (let i = 0; i < 4; i++) c.box(0.06, 0.2, 0.04, 'gold', -7.12, TOP + 0.3, 2.52 + i * 0.19);
  },
  caps(c) {
    for (let i = 0; i < 4; i++) c.box(0.38, 0.19, 0.72, 'chip', -1.85 + i * 0.49, BOT - 0.095, -2.95);
    for (let i = 0; i < 6; i++)
      for (const z of [-2.55, -3.12]) {
        const x = 0.62 + i * 0.85;
        c.box(0.72, 0.19, 0.44, 'chip', x, BOT - 0.095, z);
        for (const k of [-1, 1]) c.box(0.077, 0.192, 0.42, 'tin', x + k * 0.316, BOT - 0.096, z);
      }
  },
  bios(c) {
    c.box(0.65, 0.1, 0.55, 'chip', -5.57, TOP + 0.05, -2.48);
    c.cyl(0.04, 0.01, 'white', -5.8, TOP + 0.105, -2.3, 'y', 10);
  },
  nordic(c) {
    c.box(0.5, 0.07, 0.5, 'chip', 6.4, TOP + 0.035, 5.16);
    c.cyl(0.03, 0.01, 'white', 6.2, TOP + 0.075, 5.35, 'y', 10);
  },

  // разъём сначала поднимается с платы, потом шлейф плавно отгибается; к стенке БП шлейфы приклеены и отходят от неё снизу вверх
  fpcWlan(c) {
    c.ribbon(
      [
        [-5.0, -2.33, 6.25],
        [-5.0, -2.33, 6.8],
        [-5.03, -2.47, 7.02],
        [-5.08, -2.95, 7.0],
        [-5.1, -3.45, 6.8],
        [-5.1, -3.62, 6.72],
        [-5.1, -3.95, 6.7],
      ],
      1.05,
      [1, 0, 0],
      'wlanOff',
      [
        [0.62, 0.8, -14, 0, 0.25],
        [0.2, 0.75, -70, 0.2, 1],
      ],
      fpcMat(c),
    );
  },
  fpcDp(c) {
    c.ribbon(
      [
        [6.7, -2.33, -1.92],
        [7.1, -2.33, -1.92],
        [7.24, -2.55, -1.95],
        [7.12, -3.4, -2.3],
        [7.12, -4.9, -3.7],
        [7.14, -6.1, -4.5],
        [7.12, -6.72, -4.55],
        [6.85, -6.8, -4.55],
        [6.35, -6.74, -4.55],
      ],
      0.95,
      [0, 0, 1],
      'dpOff',
      [
        [0.86, 0.94, 14, 0, 0.15],
        [0.82, 0.94, 62, 0.15, 0.5],
        [0.45, 0.85, 22, 0.4, 0.75],
        [0.06, 0.5, 44, 0.55, 1],
      ],
      fpcMat(c),
    );
  },
  fpcSsd(c) {
    c.ribbon(
      [
        [-6.6, -2.33, -2.04],
        [-7.1, -2.33, -2.04],
        [-7.24, -2.55, -2.05],
        [-7.12, -3.4, -2.05],
        [-7.12, -4.7, -2.5],
        [-7.14, -5.7, -3.5],
        [-7.13, -6.36, -3.95],
        [-6.92, -6.47, -3.95],
        [-6.35, -6.44, -3.95],
      ],
      0.95,
      [0, 0, 1],
      'ssdOff',
      [
        [0.85, 0.94, -14, 0, 0.25],
        [0.79, 0.94, -96, 0.2, 1],
        [0.45, 0.8, -14, 0.55, 0.75, 'ssdBoard'],
        [0.06, 0.5, -50, 0.65, 1, 'ssdBoard'],
        [0.79, 0.94, 34, 0.7, 1, 'ssdBoard'],
      ],
      fpcMat(c),
    );
  },
  fpcLan(c) {
    c.ribbon(
      [
        [-6.3, -2.33, -4.45],
        [-6.3, -2.33, -4.95],
        [-6.31, -2.1, -5.6],
        [-6.33, -1.98, -6.3],
        [-6.34, -2.05, -6.72],
        [-6.35, -2.35, -6.79],
        [-6.35, -2.78, -6.75],
      ],
      1.05,
      [1, 0, 0],
      'lanOff',
      [
        [0.72, 0.86, 14, 0, 0.25],
        [0.6, 0.86, 62, 0.2, 1],
      ],
      fpcMat(c),
    );
  },

  antAux(c) {
    ant(
      c,
      'F7F AUX ANT',
      'x',
      [7.24, 4.6, -5.7],
      1.5,
      2.4,
      [
        [7.3, 3.7, -5.3],
        [7.3, 1.2, -5.0],
        [7.3, 0.1, -4.4],
        [7.32, -1.2, -2.2],
        [7.36, -1.45, 0.5],
        [7.36, -1.45, 5.6],
        [6.9, -1.45, 6.6],
        [5, -1.45, 6.95],
        [0.4, -1.45, 6.95],
        [-1.8, -1.55, 7.05],
        [-2.35, -2.2, 7.1],
        [-2.4, -3.1, 6.78],
      ],
      [
        {
          step: 'aux',
          end: 0,
          hold: [7.36, -1.45, 0.5],
          path: [
            [7.6, 3.75, -5.2],
            [8.6, 4.1, -4.4],
            [11, 4.6, -2.4],
          ],
          exit: [-0.1, -1, 0.1],
          rot: [0, -36, 0],
        },
        {
          step: 'coaxOff',
          end: 1,
          hold: [1.6, -1.45, 6.95],
          path: [
            [-2.4, -3.0, 7.15],
            [-2.2, -2.8, 7.9],
            [-1.5, -2.5, 8.8],
          ],
          exit: [0.8, 0.5, -0.35],
        },
      ],
    );
  },
  antMain(c) {
    ant(
      c,
      'F7F MAIN ANT',
      'y',
      [-5.4, 6.99, -5.75],
      2.4,
      1.5,
      [
        [-6.2, 7.02, -5.3],
        [-6.7, 7.0, -4.6],
        [-6.95, 6.5, -2.2],
        [-6.95, 3.2, -2.1],
        [-6.95, -0.9, -2.0],
        [-7.15, -1.4, -0.8],
        [-7.25, -1.42, 1.6],
        [-7.3, -1.42, 5.8],
        [-6.7, -1.42, 6.95],
        [-4.4, -1.45, 6.98],
        [-3.2, -1.9, 7.15],
        [-3.05, -2.5, 7.1],
        [-3.05, -3.1, 6.78],
      ],
      [
        {
          step: 'main',
          end: 0,
          hold: [-7.25, -1.42, 1.6],
          path: [
            [-6.3, 7.6, -5.2],
            [-8, 8.6, -4.8],
            [-12.4, 8.2, -4.2],
          ],
          exit: [0.3, -1, 0.4],
          rot: [10, 0, 42],
        },
        {
          step: 'coaxOff',
          end: 1,
          hold: [-4.4, -1.45, 6.98],
          path: [
            [-3.05, -3.0, 7.15],
            [-3.0, -2.8, 7.7],
            [-2.8, -2.6, 8.3],
          ],
          exit: [-0.7, 0.6, -0.4],
        },
      ],
    );
  },
  antNordic(c) {
    stamped(c, 6.95, 1);
    c.rope(
      [
        [6.95, 3.4, 4.7],
        [7.24, 1, 4.9],
        [7.26, -1.1, 5.2],
        [7.28, -1.55, 6.1],
        [7.05, -1.85, 6.8],
        [6.72, -2.32, 6.6],
      ],
      0.045,
      'cable',
      [
        {
          step: 'nordicOff',
          end: 1,
          hold: [7.26, -1.1, 5.2],
          path: [
            [6.75, -2.1, 6.65],
            [6.95, -1.8, 7.0],
            [7.7, -1.5, 7.3],
          ],
          exit: [0.3, 0.5, -0.6],
          walls: ['fins'],
        },
      ],
    );
  },
  antBt(c) {
    stamped(c, -6.2, -1);
    c.rope(
      [
        [-6.2, 3.4, 4.8],
        [-6.62, 1, 5.0],
        [-6.62, -1.1, 5.5],
        [-6.5, -1.4, 6.7],
        [-5.2, -1.45, 6.95],
        [-4.0, -1.9, 7.1],
        [-3.72, -2.5, 7.1],
        [-3.7, -3.1, 6.78],
      ],
      0.045,
      'cable',
      [
        {
          step: 'coaxOff',
          end: 1,
          hold: [-5.2, -1.45, 6.95],
          path: [
            [-3.7, -3.0, 7.15],
            [-3.65, -2.9, 7.6],
            [-3.6, -2.7, 8.1],
          ],
          exit: [-0.7, 0.5, -0.4],
        },
      ],
    );
  },
};
const fpcMat = (c) =>
  c.own({
    roughness: 0.5,
    side: DS,
    map: canvasTex(256, 1024, (g, w, h) => {
      const title = { fpcLan: 'LAN', fpcWlan: 'WLAN', fpcDp: 'DP/HDMI', fpcSsd: 'SSD' }[c.g.name];
      g.fillStyle = '#161616';
      g.fillRect(0, 0, w, h);
      for (const y of [0, 930]) {
        g.fillStyle = '#888682';
        g.fillRect(7, y, 242, 94);
        g.fillStyle = '#b4ada0';
        g.fillRect(18, y + 12, 220, 70);
        g.fillStyle = '#454441';
        for (let i = 0; i < 21; i++) g.fillRect(24 + i * 10, y + 15, 4, 17);
      }
      g.fillStyle = '#ddd';
      g.font = 'bold 45px sans-serif';
      g.textAlign = 'center';
      g.fillText(title, 128, 185, 230);
      g.fillText('MB', 128, 880);
      g.font = '28px monospace';
      g.fillText('F7F  REV 04', 128, 230);
    }),
  });
function ant(c, label, face, at, w, h, pts, runs) {
  const g = new THREE.Group();
  c.g.add(g);
  if (face === 'x') c.box(0.04, h, w, 'chip', 0, 0, 0, g);
  else c.box(w, 0.04, h, 'chip', 0, 0, 0, g);
  for (const k of [-1, 1]) {
    if (face === 'x') c.box(0.022, 0.12, w * 0.78, 'tin', 0.021, k * h * 0.38, 0, g);
    else c.box(w * 0.78, 0.022, 0.12, 'tin', 0, 0.021, k * h * 0.38, g);
  }
  const t = c.plane(
    w * 0.9,
    0.42,
    c.own({
      map: canvasTex(512, 144, (k, W, H) => {
        k.fillStyle = '#17181b';
        k.fillRect(0, 0, W, H);
        k.fillStyle = '#ddd';
        k.font = '700 62px Helvetica, Arial';
        k.fillText(label, 24, 94);
      }),
      roughness: 0.6,
    }),
    face === 'x' ? 0.025 : 0,
    face === 'x' ? 0.5 : 0.025,
    face === 'x' ? 0 : 0.3,
    face === 'x' ? 'x' : 'y',
  );
  g.add(t);
  c.rope(pts, 0.045, 'cable', runs, g, at);
}
function stamped(c, x, s) {
  const y = 4.3,
    z = 4.7;
  c.box(0.05, 1.9, 0.8, 'steel', x - s * 0.12, y, z);
  for (const d of [-1, 1]) {
    c.box(0.24, 0.075, 0.5, 'steel', x + s * 0.02, y + 0.1 + d * 0.62, z);
    c.box(0.18, 0.085, 0.25, 'tin', x + s * 0.01, y + d * 0.81, z + 0.26);
  }
  c.box(0.04, 1.25, 0.52, 'tin', x + s * 0.14, y + 0.1, z);
  for (let i = 0; i < 4; i++) c.box(0.02, 0.07, 0.32, 'plastic', x + s * 0.166, y - 0.3 + i * 0.22, z).rotation.x = i % 2 ? 0.48 : -0.48;
}

const torx = new THREE.ShapeGeometry(
  new THREE.Shape(
    Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2,
        r = 0.098 + 0.022 * Math.cos(a * 6);
      return new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
    }),
  ),
);
const helix = (L) => {
  const T = Math.max(3, Math.round(L / 0.075)),
    P = [];
  for (let i = 0; i <= T * 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    P.push(new THREE.Vector3(0.085 * Math.cos(a), -0.12 - ((L - 0.04) * i) / (T * 10), 0.085 * Math.sin(a)));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), T * 10, 0.018, 4);
};
// резьба правая: выкручивается против часовой стрелки, если смотреть на шляпку
export function buildScrews(c, p) {
  const L = (p.len || 9) / 10,
    ax = V(p.axis),
    q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax);
  p.spin = [];
  for (const at of p.pos) {
    const g = new THREE.Group();
    g.position.set(...at);
    g.quaternion.copy(q);
    g.userData.keep = true;
    c.g.add(g);
    p.spin.push({ g, at: V(at), ax, q, len: p.captive ? 0.3 : L });
    c.cyl(0.2, 0.1, 'screw', 0, -0.05, 0, 'y', 24, g);
    c.cyl(0.075, L, 'screw', 0, -0.1 - L / 2, 0, 'y', 10, g);
    c.mesh(helix(L), 'screw', 0, 0, 0, g);
    const s = c.mesh(torx, 'hole', 0, 0.006, 0, g);
    s.rotation.x = -Math.PI / 2;
  }
}
export { DS, V, canvasTex };
