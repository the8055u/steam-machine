// Режим «Воздух»: потоки и условные температуры
import * as THREE from 'three';
import { V, FAN_C } from '../model/shapes.js';
import { clamp01, calm, live } from './core.js';
import { scene } from './scene.js';

export const heatMat = new THREE.ShaderMaterial({
  uniforms: { uLoad: { value: 0.8 } },
  side: THREE.DoubleSide,
  vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uLoad; varying vec3 vW; varying vec3 vN; float g(vec3 p, vec3 c, float r){ vec3 d=(p-c)/r; return exp(-dot(d,d)); }
  vec3 jet(float t){ return clamp(vec3(1.5-abs(4.*t-3.),1.5-abs(4.*t-2.),1.5-abs(4.*t-1.)),0.,1.); }
  void main(){ vec3 p=vW; float t=.12+uLoad*(g(p,vec3(3.4,-2.3,.7),3.)+.6*g(p,vec3(-2.3,-2.3,-.4),2.4)+.42*g(p,vec3(0.,-4.7,1.),5.)+.3*g(p,vec3(1.5,-2.4,-2.9),2.6)+(p.y>-2.3?.62*exp(-(p.y+1.9)/5.5)*(.5+.5*smoothstep(6.,-4.,p.z))*(1.-.35*abs(p.x)/7.):0.)+.22*smoothstep(-3.,-8.,p.z));
  t-=.08*smoothstep(4.,7.5,p.z); vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.); float l=.62+.38*max(dot(n,normalize(vec3(-.3,.6,.7))),0.); gl_FragColor=vec4(jet(clamp(t,0.,1.))*l,1.); }`,
});
const jet = (t) => [clamp01(1.5 - Math.abs(4 * t - 3)), clamp01(1.5 - Math.abs(4 * t - 2)), clamp01(1.5 - Math.abs(4 * t - 1))];
export const flow = { load: 0.8, playing: !calm, streams: [], g: new THREE.Group() };
scene.add(flow.g);
flow.g.visible = false;
{
  const N = 140,
    K = 7,
    [, FY] = FAN_C,
    FIN = 0.294,
    rot = (x, y, a, k = 1) => {
      const dy = y - FY;
      return [k * (x * Math.cos(a) - dy * Math.sin(a)), FY + k * (x * Math.sin(a) + dy * Math.cos(a))];
    };
  const toFan = (x, y, R) => {
    const dy = y - FY,
      r = Math.hypot(x, dy) || 1,
      m = Math.max(2.7 / r > 1 ? 2.7 / r : 0, Math.min(1, R / r));
    return [x * m, FY + dy * m];
  };
  const out = (x, y) => [
      [...rot(x, y, -0.45), -6.9],
      [...rot(x, y, -0.7, 1.12), -9],
      [...rot(x, y, -0.85, 1.25), -12.5],
    ],
    seeds = [];
  const Y = [-0.8, 1.4, 3.6, 5.5];
  for (let k = 1; k < 34; k += 3)
    for (let j = 0; j < 2; j++) {
      const x1 = -5.9 + (k + 0.5) * FIN,
        y1 = Y[(Math.floor(k / 3) + j * 2) % 4],
        top = y1 > 3 && Math.abs(x1) < 5.5,
        s = Math.sign(x1) || 1;
      const inn = top
          ? [
              [x1 * 0.95, 10.4, 11],
              [x1, 7.8, 8.7],
              [x1, 6.6, 8.2],
              [x1, y1, 7.3],
            ]
          : [
              [s * 10.6, y1, 11],
              [s * 8, y1, 8.5],
              [s * 6.9, y1, 8.1],
              [x1, y1, 7.3],
            ],
        [xf, yf] = toFan(x1, y1, 5.3),
        h = 0.5 * Math.exp(-(y1 + 1.9) / 5.5) * (1 - (0.4 * Math.abs(x1)) / 7);
      seeds.push({
        pts: [...inn, [x1, y1, 6], [x1, y1, -3.6], [x1 + (xf - x1) * 0.7, y1 + (yf - y1) * 0.7, -4.4], [xf, yf, -5.4], ...out(xf, yf)],
        tf: (L) => [
          0.04,
          0.05,
          0.06,
          0.07,
          0.1,
          0.1 + L * (0.35 + h),
          0.1 + L * (0.35 + h),
          0.1 + L * (0.35 + h),
          0.1 + L * (0.33 + h),
          0.1 + L * (0.3 + h * 0.9),
          0.1 + L * (0.24 + h * 0.8),
        ],
      });
    }
  for (const [x0, xs] of [
    [-4, -3.2],
    [-1.5, -0.3],
    [1.6, 0.5],
    [4, 3],
  ])
    for (const z0 of [4.2, 1.4, -1]) {
      const [xf, yf] = toFan(x0 * 0.7, -4.2, 5.3);
      seeds.push({
        pts: [
          [x0, -10.4, z0],
          [x0, -7.4, z0],
          [x0, -6.4, z0 + 0.4],
          [xs, -6.1, 4.9],
          [xs, -5.1, 5.2],
          [x0, -4.4, 3.4],
          [x0, -4.3, -3.4],
          [xf, yf, -5.4],
          ...out(xf, yf),
        ],
        tf: (L) => [
          0.04,
          0.05,
          0.08,
          0.1,
          0.1 + L * 0.08,
          0.1 + L * 0.16,
          0.1 + L * 0.3,
          0.1 + L * 0.3,
          0.1 + L * 0.28,
          0.1 + L * 0.26,
          0.1 + L * 0.22,
        ],
      });
    }
  let sr = 11;
  const rnd = () => (sr = (sr * 16807) % 2147483647) / 2147483647;
  for (const sd of seeds) {
    const cv = new THREE.CatmullRomCurve3(sd.pts.map(V), false, 'centripetal'),
      sp = cv.getSpacedPoints(N - 1),
      pos = new Float32Array(N * 3),
      ci = new Float32Array(N);
    sp.forEach((v, i) => {
      pos.set([v.x, v.y, v.z], i * 3);
      ci[i] = cv.getUtoTmapping(i / (N - 1)) * (sd.pts.length - 1);
    });
    flow.streams.push({
      tf: sd.tf,
      pos,
      ci,
      temp: new Float32Array(N),
      len: cv.getLength(),
      u: Float32Array.from({ length: K }, (_, k) => (k + rnd() * 0.6) / K),
    });
  }
  const lp = new Float32Array(seeds.length * (N - 1) * 6),
    lg = new THREE.BufferGeometry();
  flow.streams.forEach((st, si) => {
    for (let i = 0; i < N - 1; i++) lp.set(st.pos.subarray(i * 3, i * 3 + 6), (si * (N - 1) + i) * 6);
  });
  lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(lp.length), 3));
  flow.lines = new THREE.LineSegments(
    lg,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.4, toneMapped: false, depthWrite: false }),
  );
  flow.arrows = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.12, 0.6, 8),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    seeds.length * K,
  );
  flow.arrows.frustumCulled = false;
  flow.g.add(flow.lines, flow.arrows);
  flow.N = N;
  flow.K = K;
}
const _c = new THREE.Color(),
  hot = (t) => {
    const [r, g, b] = jet(t);
    return _c.setRGB(r, g, b, THREE.SRGBColorSpace);
  };
export function recolorFlow() {
  const { N } = flow,
    col = flow.lines.geometry.attributes.color;
  flow.streams.forEach((st, si) => {
    const ct = st.tf(flow.load);
    for (let i = 0; i < N; i++) {
      const c = st.ci[i],
        a = Math.floor(c),
        b = Math.min(ct.length - 1, a + 1);
      st.temp[i] = ct[a] + (ct[b] - ct[a]) * (c - a);
    }
    for (let i = 0; i < N - 1; i++) {
      const o = (si * (N - 1) + i) * 6;
      hot(st.temp[i]).toArray(col.array, o);
      hot(st.temp[i + 1]).toArray(col.array, o + 3);
    }
  });
  col.needsUpdate = true;
  heatMat.uniforms.uLoad.value = flow.load;
  live.dirty = true;
}
export const UP = new THREE.Vector3(0, 1, 0),
  _p = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _m = new THREE.Matrix4();
export function updateFlow(dt) {
  const { N, K } = flow;
  let n = 0;
  for (const st of flow.streams)
    for (let k = 0; k < K; k++, n++) {
      const i0 = Math.min(N - 2, Math.floor(st.u[k] * (N - 1))),
        z = st.pos[i0 * 3 + 2],
        v = z > -3.4 ? 0.9 : z > -7.2 ? 2.2 : 1.6;
      st.u[k] = (st.u[k] + (dt * v * (0.35 + flow.load) * 4.5) / st.len) % 1;
      const f = st.u[k] * (N - 1),
        i = Math.min(N - 2, Math.floor(f));
      _p.fromArray(st.pos, i * 3);
      _d.fromArray(st.pos, i * 3 + 3).sub(_p);
      _p.addScaledVector(_d, f - i);
      _q.setFromUnitVectors(UP, _d.normalize());
      const a = THREE.MathUtils.smoothstep(st.u[k], 0, 0.04) * (1 - THREE.MathUtils.smoothstep(st.u[k], 0.9, 1));
      flow.arrows.setMatrixAt(n, _m.compose(_p, _q, _s.set(a, a * (0.7 + 0.35 * v), a)));
      flow.arrows.setColorAt(n, hot(st.temp[i]));
    }
  flow.arrows.instanceMatrix.needsUpdate = true;
  if (flow.arrows.instanceColor) flow.arrows.instanceColor.needsUpdate = true;
}
