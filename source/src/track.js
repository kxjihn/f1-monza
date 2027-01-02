import { CIRCUITS } from './circuits.js';
export const DS = 2;
// 지금 서킷. setCircuit()을 부른 뒤 buildTrack()을 다시 해야 함
export let CIRCUIT = CIRCUITS.monza, START_S = CIRCUIT.startS, PIT = CIRCUIT.pit;
let dem = CIRCUIT.data.dem;
export function setCircuit(id) { CIRCUIT = CIRCUITS[id] || CIRCUITS.monza; START_S = CIRCUIT.startS; PIT = CIRCUIT.pit; dem = CIRCUIT.data.dem; }
export const mod = (a, n) => ((a % n) + n) % n;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// 고도: 위성 고도 데이터(약 9m 해상도)를 평활화한 격자. 도로와 지면이 같은 함수를 씀
export function height(x, z) {
  const u = clamp((x - dem.x0) / dem.step, 0, dem.nx - 1.001), v = clamp((-z - dem.y0) / dem.step, 0, dem.ny - 1.001);
  const i = u | 0, j = v | 0, f = u - i, g = v - j, h = dem.h, n = dem.nx, sf = f, sg = g;
  // Catmull-Rom 보간으로 기울기까지 연속
  const at = (a, b) => h[clamp(b, 0, dem.ny - 1) * n + clamp(a, 0, n - 1)];
  const cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const row = q => cr(at(i - 1, q), at(i, q), at(i + 1, q), at(i + 2, q), sf);
  return cr(row(j - 1), row(j), row(j + 1), row(j + 2), sg);
}
export function normalAt(x, z, out) {
  const e = 2, hx = (height(x + e, z) - height(x - e, z)) / (2 * e), hz = (height(x, z + e) - height(x, z - e)) / (2 * e);
  const l = Math.hypot(hx, 1, hz); return out.set(-hx / l, 1 / l, -hz / l);
}
function resampleClosed(src, step) {
  const n = src.length / 2, P = i => { i = mod(i, n); return [src[2 * i], -src[2 * i + 1]]; };
  const fine = [];
  for (let i = 0; i < n; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    for (let k = 0; k < 8; k++) {
      const t = k / 8, f = q => b[q] + .5 * t * (c[q] - a[q] + t * (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q] + t * (3 * (b[q] - c[q]) + d[q] - a[q])));
      fine.push([f(0), f(1), i + t]);
    }
  }
  fine.push([...P(0), n]);
  const D = [0]; for (let i = 1; i < fine.length; i++) D.push(D[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const L = D[D.length - 1], N = Math.round(L / step), out = []; let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i / N * L; while (D[j + 1] < s) j++;
    const t = (s - D[j]) / (D[j + 1] - D[j]); out.push([0, 1, 2].map(q => lerp(fine[j][q], fine[j + 1][q], t)));
  }
  return { pts: out, L, N };
}
function gauss(a, sig) {
  const N = a.length, r = Math.ceil(sig * 3), w = []; let S = 0; for (let i = -r; i <= r; i++) { const g = Math.exp(-i * i / 2 / sig / sig); w.push(g); S += g; }
  return Float32Array.from({ length: N }, (_, i) => { let s = 0; for (let k = -r; k <= r; k++) s += w[k + r] * a[mod(i + k, N)]; return s / S; });
}
export function buildTrack() {
  const C = CIRCUIT, data = C.data;
  const { pts, L, N } = resampleClosed(data.center, DS);
  const F = () => new Float32Array(N), T = { L, N, ds: L / N, x: F(), z: F(), y: F(), tx: F(), tz: F(), rx: F(), rz: F(), k: F(), wr: F(), wl: F(), race: F(), rk: F(), dl: F(), dr: F() };
  const xs = gauss(pts.map(p => p[0]), 1.5), zs = gauss(pts.map(p => p[1]), 1.5), nr = data.wr.length;
  for (let i = 0; i < N; i++) {
    T.x[i] = xs[i]; T.z[i] = zs[i]; T.y[i] = height(xs[i], zs[i]);
    const u = pts[i][2], a = mod(Math.floor(u), nr), b = (a + 1) % nr, t = u - Math.floor(u);
    T.wr[i] = lerp(data.wr[a], data.wr[b], t); T.wl[i] = lerp(data.wl[a], data.wl[b], t);
  }
  T.wr = gauss(T.wr, 4); T.wl = gauss(T.wl, 4);
  for (let i = 0; i < N; i++) {
    const a = mod(i - 1, N), b = (i + 1) % N, dx = xs[b] - xs[a], dz = zs[b] - zs[a], l = Math.hypot(dx, dz);
    T.tx[i] = dx / l; T.tz[i] = dz / l; T.rx[i] = -dz / l; T.rz[i] = dx / l;
  }
  for (let i = 0; i < N; i++) { const a = mod(i - 1, N), b = (i + 1) % N; T.k[i] = ((T.tx[b] - T.tx[a]) * T.rx[i] + (T.tz[b] - T.tz[a]) * T.rz[i]) / (2 * T.ds); }
  T.k = gauss(T.k, 1.5);
  // 레이싱 라인(최소 곡률) -> 중심선 기준 횡오프셋
  const R = resampleClosed(data.race, DS); let h = 0;
  for (let i = 0; i < N; i++) {
    let best = 1e9, bj = h; const g = Math.round(i * R.N / N);
    for (let o = -40; o <= 40; o++) { const j = mod(g + o, R.N), p = R.pts[j], al = Math.abs((p[0] - xs[i]) * T.tx[i] + (p[1] - zs[i]) * T.tz[i]); if (al < best) { best = al; bj = j; } }
    const p = R.pts[bj]; T.race[i] = clamp((p[0] - xs[i]) * T.rx[i] + (p[1] - zs[i]) * T.rz[i], -T.wl[i] + 1.1, T.wr[i] - 1.1);
  }
  T.race = gauss(T.race, 3);
  const rxp = xs.map((x, i) => x + T.rx[i] * T.race[i]), rzp = zs.map((z, i) => z + T.rz[i] * T.race[i]);
  for (let i = 0; i < N; i++) {
    const a = mod(i - 3, N), b = (i + 3) % N, x1 = rxp[i] - rxp[a], z1 = rzp[i] - rzp[a], x2 = rxp[b] - rxp[i], z2 = rzp[b] - rzp[i];
    T.rk[i] = Math.atan2(x1 * z2 - z1 * x2, x1 * x2 + z1 * z2) / ((Math.hypot(x1, z1) + Math.hypot(x2, z2)) / 2);
  }
  T.rk = gauss(T.rk, 2);
  // 런오프: [s0, s1, 왼쪽폭, 오른쪽폭, 재질]
  T.zones = C.zones;
  const bl = F().fill(C.run), br = F().fill(C.run);
  for (const [a, b, l, r] of T.zones) for (let i = 0; i < N; i++) { const s = i * T.ds; if (s >= a && s <= b) { bl[i] = Math.max(bl[i], l); br[i] = Math.max(br[i], r); } }
  T.dl = gauss(bl, 9); T.dr = gauss(br, 9);
  for (let i = 0; i < N; i++) { const s = i * T.ds, q = s > L / 2 ? s - L : s; const w = smooth(PIT.in + 25, PIT.in + 65, q) * (1 - smooth(PIT.out - 100, PIT.out - 20, q)); T.dr[i] = lerp(T.dr[i], PIT.wall, w); T.dl[i] = Math.max(T.dl[i], T.wl[i] + C.margin + .4); T.dr[i] = Math.max(T.dr[i], T.wr[i] + C.margin); }
  // 입체 교차(스즈카): 위로 지나가는 구간을 들어 올림
  T.lift = F(); if (C.bridge) for (let i = 0; i < N; i++) { const d = Math.abs(mod(i * T.ds - C.bridge + L / 2, L) - L / 2); T.lift[i] = 6.5 * (1 - smooth(30, 240, d)); T.y[i] += T.lift[i]; }
  // 거리장 격자
  const m = 130, cs = 3; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); z0 = Math.min(z0, zs[i]); z1 = Math.max(z1, zs[i]); }
  x0 -= m; z0 -= m; x1 += m; z1 += m; const gw = Math.ceil((x1 - x0) / cs), gh = Math.ceil((z1 - z0) / cs), dist = new Float32Array(gw * gh).fill(999), idx = new Int32Array(gw * gh).fill(-1), rad = Math.ceil(90 / cs);
  for (let i = 0; i < N; i += 2) {
    const ci = Math.floor((xs[i] - x0) / cs), cj = Math.floor((zs[i] - z0) / cs);
    for (let b = cj - rad; b <= cj + rad; b++) for (let a = ci - rad; a <= ci + rad; a++) if (a >= 0 && b >= 0 && a < gw && b < gh) { const d = Math.hypot(x0 + (a + .5) * cs - xs[i], z0 + (b + .5) * cs - zs[i]), q = b * gw + a; if (d < dist[q]) { dist[q] = d; idx[q] = i; } }
  }
  T.grid = { x0, z0, cs, gw, gh, dist, idx };
  T.distAt = (x, z) => { const a = Math.floor((x - x0) / cs), b = Math.floor((z - z0) / cs); return a < 0 || b < 0 || a >= gw || b >= gh ? 999 : dist[b * gw + a]; };
  T.locate = (x, z, hint, o = {}) => {
    let bi = -1, bd = 1e12; const test = i => { i = mod(i, N); const d = (x - xs[i]) ** 2 + (z - zs[i]) ** 2; if (d < bd) { bd = d; bi = i; } };
    if (hint == null || hint < 0) for (let i = 0; i < N; i += 3) test(i); const c = bi >= 0 ? bi : hint; for (let k = -14; k <= 14; k++) test(c + k);
    const al = (x - xs[bi]) * T.tx[bi] + (z - zs[bi]) * T.tz[bi];
    o.i = bi; o.s = mod(bi * T.ds + al, L); o.lat = (x - xs[bi]) * T.rx[bi] + (z - zs[bi]) * T.rz[bi]; return o;
  };
  T.at = (arr, s) => { const u = mod(s, L) / T.ds, i = Math.floor(u) % N, j = (i + 1) % N, t = u - Math.floor(u); return arr[i] + (arr[j] - arr[i]) * t; };
  T.pos = (s, lat, o) => { o.x = T.at(T.x, s) + T.at(T.rx, s) * lat; o.z = T.at(T.z, s) + T.at(T.rz, s) * lat; o.y = height(o.x, o.z) + T.at(T.lift, s); return o; };
  T.pitLat = s => { const q = s > L / 2 ? s - L : s, i = PIT.in; const e = T.at(T.wr, s) - 1.6; return lerp(e, PIT.lane, smooth(i + 10, i + 10 + PIT.e, q) * (1 - smooth(PIT.out - PIT.x, PIT.out, q))); };
  T.surface = (loc) => { const { i, lat } = loc, w = lat > 0 ? T.wr[i] : T.wl[i], e = Math.abs(lat) - w; if (e < 0) return 0; if (e < 1.35 && T.kerb(i, lat)) return 1; const s = i * T.ds; for (const zn of T.zones) if (s >= zn[0] && s <= zn[1] && (lat < 0 ? zn[2] : zn[3]) > 15) { if (zn[4] === 'a') return e < 1.5 ? 2 : 4; return e < 3.5 ? 2 : 3; } return 2; };
  const ka = gauss(T.k.map(Math.abs), 5); T.kerb = i => ka[mod(i, N)] > .0035;
  return T;
}
// 코너별 속도 프로파일 (AI, 레이싱 라인 색, 브레이크 보조가 공유)
export function speedProfile(T, mu, P = {}) {
  const N = T.N, v = new Float32Array(N), m = 830, cl = P.cl || 3.55, cd = 1.05, g = 9.81;
  for (let i = 0; i < N; i++) { const k = Math.abs(T.rk[i]) + 1e-5, d = k - mu * .6 * cl / m; v[i] = d <= 0 ? 98 : Math.min(98, Math.sqrt(mu * g / d)); }
  for (let p = 0; p < 2; p++) for (let i = N - 1; i >= 0; i--) {
    const j = (i + 1) % N, u = v[j], G = mu * (g + .6 * cl * u * u / m), la = u * u * Math.abs(T.rk[j]), b = Math.sqrt(Math.max(0, G * G - la * la)) * .86 + .6 * cd * u * u / m;
    v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * b * T.ds));
  }
  return v;
}
