// F1 차체 형상 (DOM 없음: tools/bakeao.mjs가 node에서도 불러 씀). x 오른쪽, y 위, z 뒤. 단위 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const WR = .355, AX = 1.7, Z0 = -2.9, Z1 = 2.6, H1 = 1.05;
const { PI, sin, cos, abs, sign, min, max, pow, round, hypot } = Math;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
const S2 = [1, -1];
// ---- 형상 도구 (모든 재질이 양면이라 감는 방향은 신경 쓰지 않음) ----
export function grid(P, nu, nv) {
  const pos = [], nor = [], id = [], e = 1e-3, a = V(), b = V(), c = V();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, p = P(u, v); pos.push(p.x, p.y, p.z);
    a.copy(P(min(1, u + e), v)).sub(P(max(0, u - e), v)); b.copy(P(u, min(1, v + e))).sub(P(u, max(0, v - e)));
    if (a.lengthSq() < 1e-14) a.copy(P(cl(u + (u < .5 ? .02 : 0)), v)).sub(P(cl(u - (u < .5 ? 0 : .02)), v)); c.crossVectors(a, b);
    if (c.lengthSq() < 1e-18) { const w = cl(v, .02, .98), z = cl(u, .02, .98); a.copy(P(z + e, w)).sub(P(z - e, w)); b.copy(P(z, w + e)).sub(P(z, w - e)); c.crossVectors(a, b); if (c.lengthSq() < 1e-18) c.set(0, 1, 0); }
    c.normalize(); nor.push(c.x, c.y, c.z);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = i * (nv + 1) + j, r = q + nv + 1; id.push(q, r, q + 1, q + 1, r, r + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(id); return g;
}
// 닫힌 형상의 노멀을 바깥쪽으로 통일 (도장 면 구분에 필요)
function out(g) { const p = g.attributes.position, n = g.attributes.normal, N = p.count; let x = 0, y = 0, d = 0; for (let i = 0; i < N; i++) { x += p.getX(i) / N; y += p.getY(i) / N; } for (let i = 0; i < N; i++) d += (p.getX(i) - x) * n.getX(i) + (p.getY(i) - y) * n.getY(i); if (d < 0) { for (let i = 0; i < n.array.length; i++) n.array[i] *= -1; g.index.array.reverse(); } return g; }
// 두께가 있는 곡면 판
function sheet(P, nu, nv, th) {
  const e = 2e-3, N = (u, v) => { const a = P(min(1, u + e), v).sub(P(max(0, u - e), v)), b = P(u, min(1, v + e)).sub(P(u, max(0, v - e))); return a.cross(b).normalize(); };
  const O = s => (u, v) => { const p = P(u, v); return p.addScaledVector(N(u, v), s * th / 2); }, A = O(1), B = O(-1), ed = f => (a, b) => { const [u, v] = f(a); return A(u, v).lerp(B(u, v), b); };
  return [grid(A, nu, nv), grid((u, v) => B(1 - u, v), nu, nv), grid(ed(a => [a, 0]), nu, 1), grid(ed(a => [a, 1]), nu, 1), grid(ed(a => [0, a]), nv, 1), grid(ed(a => [1, a]), nv, 1)];
}
// 키 표를 부드럽게 보간
export function keyed(keys) { const n = keys.length - 1; return u => { const f = min(n - 1e-6, max(0, u * n)), i = Math.floor(f), t = f - i, A = keys[max(0, i - 1)], B = keys[i], C = keys[i + 1], D = keys[min(n, i + 2)]; return B.map((b, q) => { const lo = min(b, C[q]), hi = max(b, C[q]), m = (hi - lo) * .12; return min(hi + m, max(lo - m, b + .5 * t * (C[q] - A[q] + t * (2 * A[q] - 5 * b + 4 * C[q] - D[q] + t * (3 * (b - C[q]) + D[q] - A[q]))))); }); }; }
// x 기준 선형표 조회
const tab = (...p) => x => { for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return mix(p[i - 1][1], p[i][1], sm(0, 1, cl((x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]))) * .5 + .5 * cl((x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]))); return p[p.length - 1][1]; };
// keys: [z, cx, cy, w, hTop, hBot, nExp, taperTop, taperBot]; full이면 한 바퀴(사이드포드), 안쪽 면은 테이퍼 없음
function surf(keys, side, full) { const S = keyed(keys); return (u, v) => { const [z, cx, cy, w, ht, hb, e, tt, tb] = S(u), a = full ? v * PI * 2 : -PI / 2 + v * PI, c = cos(a), s = sin(a), pw = 2 / e, X = sign(c) * pow(abs(c) + 1e-9, pw), Y = sign(s) * pow(abs(s) + 1e-9, pw), tp = full && X < 0 ? 1 : 1 - (Y > 0 ? tt * Y : -tb * Y); return V(side * (cx + X * w * tp), cy + (Y > 0 ? Y * ht : Y * hb), z); }; }
const both = (keys, nu, nv) => S2.map(s => out(grid(surf(keys, s), nu, nv)));
// 흡입구: 테두리(ring)에서 둥근 입술 + 안쪽 터널
function inlet(ring, c, k, lip, depth, n, narrow = .7) {
  const I = v => ring(v).sub(c).multiplyScalar(k).add(c);
  return { lip: grid((u, v) => ring(v).lerp(I(v), (1 - cos(PI * u)) / 2).add(V(0, 0, -lip * sin(PI * u))), 6, n), tun: grid((u, v) => I(v).sub(c).multiplyScalar(mix(1, narrow, u)).add(c).add(V(0, 0, depth * u)), 4, n), back: grid((u, v) => I(v).sub(c).multiplyScalar(narrow * max(u, .001)).add(c).add(V(0, 0, depth)), 1, n) };
}
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))); return g; };
// 날개: f(u)->{x,y,z,chord,ang,th,cam,roll}
function foil(f, nu, nv) {
  const P = (u, v) => { const s = f(u), a = v * PI * 2, c = (1 - cos(a)) / 2, h = s.th * 2.6 * Math.sqrt(c) * (1 - c * .97) * (a < PI ? .55 : -.75) - (s.cam ?? .09) * 4 * c * (1 - c), z = c * s.chord, y = h * s.chord, ca = cos(s.ang), sa = sin(s.ang), up = z * sa + y * ca, r = s.roll || 0; return V(s.x - sin(r) * up, s.y + cos(r) * up, s.z + z * ca - y * sa); };
  const cap = u0 => grid((u, v) => P(u0, u * .5).lerp(P(u0, 1 - u * .5), v), max(4, nv >> 1), 1); return [out(grid(P, nu, nv)), cap(0), cap(1)];
}
function plate(pts, th, map, bev = 0) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), { depth: th, bevelEnabled: false, curveSegments: 6 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getX(i), y = p.getY(i), t = p.getZ(i); p.setXYZ(i, map(z, y) + t - th / 2, y, z); } for (let i = 0; i < p.count; i += 3) { const a = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]; p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, ...a); } g.computeVertexNormals(); return g; }
// 유선형 단면 암: w = 앞뒤 폭, h = 두께
export function arm(a, b, w = .035, h = .014, n = 10) { const d = b.clone().sub(a).normalize(), f = V(0, 0, 1).addScaledVector(d, -d.z).normalize(); if (f.lengthSq() < .5) f.set(0, 1, 0); const up = d.clone().cross(f); return grid((u, v) => { const t = v * PI * 2; return a.clone().lerp(b, u).addScaledVector(f, cos(t) * w).addScaledVector(up, sin(t) * h * (1 + .35 * -cos(t))); }, 1, n); }
function tube(pts, r, nu, nv, sq = 1) { const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), R = typeof r === 'function' ? r : () => r; return out(grid((u, v) => { const p = c.getPoint(u), t = c.getTangent(u), n = V(0, 1, 0).addScaledVector(t, -t.y).normalize(), b = t.clone().cross(n), a = v * PI * 2; return p.addScaledVector(b, cos(a) * R(u)).addScaledVector(n, sin(a) * R(u) * sq); }, nu, nv)); }
const ell = (x, y, z, a, b, c, n, m) => new THREE.SphereGeometry(1, n, m).applyMatrix4(new THREE.Matrix4().makeScale(a, b, c)).translate(x, y, z);
const cylX = (r0, r1, w, x, y, z, n, open) => new THREE.CylinderGeometry(r0, r1, w, n, 1, open).rotateZ(PI / 2).translate(x, y, z);
const cylZ = (r0, r1, w, x, y, z, n, open) => new THREE.CylinderGeometry(r0, r1, w, n, 1, open).rotateX(PI / 2).translate(x, y, z);
// ---- 합치기 + UV ----------------------------------------------
function merge(a, uv) {
  a = a.flat(4).map(g => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.morphAttributes = {}; if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); return g; });
  const g = mergeGeometries(a), P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, pos = [], nor = [], u2 = [], id = [], m = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = hypot(nx, ny, nz); if (l < 1e-10) continue; const mx = N[a] + N[b] + N[c], my = N[a + 1] + N[b + 1] + N[c + 1], mz = N[a + 2] + N[b + 2] + N[c + 2], f = (nx * mx + ny * my + nz * mz < 0 ? -1 : 1) / l; nx *= f; ny *= f; nz *= f;
    const X = (P[a] + P[b] + P[c]) / 3, zone = uv === 'flap' ? (ny > .1 ? 2 : 3) : uv === 'paint' ? (ny > .8 ? 2 : (abs(nx) > .2 ? nx : X) >= 0 ? 0 : 1) : abs(ny) > .6 ? 2 : abs(nx) > .6 ? 0 : 1, tri = [];
    for (const k of [a, b, c]) { const h = k * 4 + zone; let q = m.get(h); if (q === undefined) { q = pos.length / 3; m.set(h, q); pos.push(P[k], P[k + 1], P[k + 2]); nor.push(N[k], N[k + 1], N[k + 2]); u2.push(...(uv ? paintUV : boxUV)(zone, P[k], P[k + 1], P[k + 2])); } tri.push(q); }
    if (f < 0) tri.reverse(); id.push(...tri);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); o.setIndex(id); return o;
}
// 도장 아틀라스: 위 1/4 = 오른쪽 옆면, 다음 1/4 = 왼쪽 옆면, 아래 1/2 = 윗면
function paintUV(zone, x, y, z) { if (zone === 3) { zone = 2; z -= z > 0 ? 5.18 : .33; } const u = (z - Z0) / (Z1 - Z0); return zone === 2 ? [u, cl(.25 + x * .25, .002, .498)] : [zone ? u : 1 - u, (zone ? .5 : .75) + .25 * cl(y / H1, .01, .99)]; }
function boxUV(zone, x, y, z) { const k = 14; return zone === 0 ? [z * k, y * k] : zone === 1 ? [x * k, y * k] : [x * k, z * k]; }
// ---- 표 --------------------------------------------------------
const TUB = [[-2.7, 0, .185, .055, .018, .016, 2.6, 0, 0], [-2.66, 0, .19, .088, .032, .026, 2.8, 0, 0], [-2.45, 0, .232, .112, .046, .046, 3.2, 0, .1], [-2.1, 0, .315, .14, .07, .075, 3.5, .05, .2], [-1.7, 0, .4, .175, .1, .115, 3.8, .08, .28], [-1.3, 0, .458, .215, .125, .165, 4, .12, .34], [-.9, 0, .487, .258, .133, .21, 4.2, .15, .36], [-.5, 0, .492, .297, .133, .25, 4.2, .17, .34], [-.1, 0, .485, .325, .135, .3, 4, .2, .26], [.3, 0, .48, .335, .155, .32, 3.6, .25, .16], [.7, 0, .465, .31, .16, .31, 3.2, .28, .1], [1.0, 0, .41, .21, .1, .24, 3, .2, .1]];
const COVER = [[.5, 0, .765, .112, .172, .1, 2.7, .3, .1], [.56, 0, .755, .13, .19, .13, 2.6, .32, 0], [.75, 0, .69, .19, .25, .22, 2.4, .48, 0], [1.05, 0, .58, .245, .325, .27, 2.2, .66, 0], [1.4, 0, .48, .225, .33, .22, 2.1, .72, 0], [1.75, 0, .42, .165, .235, .16, 2.1, .66, 0], [2.02, 0, .385, .115, .13, .11, 2.2, .45, 0], [2.14, 0, .375, .092, .09, .085, 2.4, .25, 0]];
const POD = [[-.46, .505, .468, .185, .076, .07, 5, .02, .06], [-.4, .505, .466, .2, .092, .09, 4.6, .03, .12], [-.12, .51, .455, .222, .118, .15, 4, .08, .36], [.25, .495, .428, .236, .13, .21, 3.6, .14, .5], [.65, .45, .39, .236, .128, .225, 3.3, .2, .5], [1.05, .37, .345, .21, .112, .2, 3, .26, .42], [1.4, .28, .31, .168, .092, .165, 2.7, .28, .28], [1.72, .205, .288, .118, .068, .125, 2.4, .22, .14], [1.98, .15, .275, .07, .042, .08, 2.3, .1, 0]];
const EDGE = tab([-1.02, .52], [-.8, .66], [-.55, .755], [.1, .8], [.9, .79], [1.18, .68], [1.34, .545], [1.7, .5], [2.05, .5]);
const roofY = z => .072 + .165 * sm(-.3, -.88, z) + .008 * sm(1.4, 1.8, z);
const wy = z => .8 + .15 * pow(cl((z - 2.0) / .44), 1.55); // 뒷날개 단면 높이
// 앞날개 요소
const FW = (y0, z0, ch, an, th, lift, drop = .02) => u => { const t = (u - .5) * 2, a = abs(t), o = min(1, a * 5.5); return { x: t * .905, y: y0 + lift * pow(a, 1.4) - drop * (1 - sm(0, 1, o)) + .012 * sin(cl((a - .15) / .7) * PI), z: z0 + .13 * pow(a, 1.5), chord: ch * (1 - .15 * a) * (.8 + .2 * o), ang: an * (.3 + .7 * sm(.05, .45, a)) * (1 - .22 * sm(.7, 1, a)), th, cam: .07 }; };
export const FPIV = V(0, .24, -2.24), RPIV = V(0, .945, 2.44);
// ---- 본체 ------------------------------------------------------
function body(q) {
  const n = (x, m = 3) => max(m, round(x * q)), H = q > .9, M = q > .3, paint = [], carbon = [], dark = [], metal = [], fwP = [], fwC = [];
  // 모노코크: 콕핏 구멍을 실제로 뚫음
  for (const g of both(TUB, n(84), n(30, 7))) { const p = g.attributes.position, id = g.index.array, o = []; for (let i = 0; i < id.length; i += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += p.getX(id[i + k]) / 3; y += p.getY(id[i + k]) / 3; z += p.getZ(id[i + k]) / 3; } if (y > .56 && (x / .225) ** 2 + ((z - .06) / .49) ** 2 < 1) continue; o.push(id[i], id[i + 1], id[i + 2]); } g.setIndex(o); paint.push(g); }
  dark.push(grid((u, v) => { const a = u * PI * 2, r = 1 - .3 * v * v; return V(cos(a) * .238 * r, .628 - .32 * v, .06 + sin(a) * .505 * r); }, n(36, 10), n(6, 2)), grid((u, v) => V(cos(u * PI * 2) * .17 * v, .308, .06 + sin(u * PI * 2) * .355 * v), n(24, 8), 1));
  // 콕핏 테두리와 헤드레스트
  for (const s of S2) {
    paint.push(tube([[s * .0, .622, -.445], [s * .1, .624, -.415], [s * .195, .628, -.27], [s * .24, .64, -.05], [s * .252, .676, .18], [s * .235, .728, .38], [s * .165, .768, .54], [s * .08, .78, .6]], u => .024 + .026 * sm(.45, .9, u), n(40, 9), n(14, 6), .85));
    dark.push(tube([[s * .185, .64, -.02], [s * .186, .68, .14], [s * .175, .715, .3], [s * .13, .74, .42], [s * .0, .745, .465]], u => .042 + .012 * sin(u * PI), n(26, 6), n(12, 5), 1.15));
  }
  // 에어박스 + 엔진 커버, 실제 흡입구
  paint.push(...both(COVER, n(64), n(28, 7)));
  for (const s of S2) { const P = surf(COVER, s), a = inlet(v => P(0, v), V(0, .775, .5), .82, .014, .2, n(28, 7), .6); paint.push(a.lip); dark.push(a.tun, a.back); }
  carbon.push(box(.01, .23, .12, 0, .78, .575), box(.17, .009, .12, 0, .765, .575));
  { const top = tab([1.0, .86], [1.3, .895], [1.75, .875], [1.98, .8], [2.04, .74]), g = sheet((u, v) => { const z = mix(.98, 2.03, u); return V(0, mix(.52 - .1 * u, top(z), v), z - (1 - v) * .1 * u); }, n(26), n(6, 2), .009); paint.push(g); }
  if (M) for (const s of S2) { // 롤후프 옆 보조 흡입구
    const c = V(s * .155, .71, .62), rg = v => V(c.x + cos(v * PI * 2) * .034, c.y + sin(v * PI * 2) * .042, c.z), a = inlet(rg, c, .78, .006, .08, n(16)); paint.push(a.lip, grid((u, v) => rg(v).sub(c).multiplyScalar(1 - .5 * u * u).add(c).add(V(-s * .02 * u, -.02 * u, .3 * u)), n(8), n(16))); dark.push(a.tun, a.back);
  }
  // 사이드포드
  for (const s of S2) {
    const P = surf(POD, s, true); paint.push(out(grid(P, n(64), n(48, 14))));
    const c = V(s * .505, .468, -.46), a = inlet(v => P(0, v), c, .88, .012, .22, n(48, 14), .8); paint.push(a.lip); dark.push(a.tun, a.back); if (M) carbon.push(box(.006, .13, .16, s * .505, .468, -.37), ...[-1, 1].map(k => box(.3, .004, .1, s * .505, .468 + k * .03, -.3)));
    // 사이드포드 위 루버
    const N = (u, v) => P(u + .004, v).sub(P(u - .004, v)).cross(P(u, v + .004).sub(P(u, v - .004))).normalize().multiplyScalar(1), nl = H ? 11 : M ? 7 : 0;
    for (let i = 0; i < nl; i++) { const u0 = .4 + i * .3 / nl, du = .017 * 11 / nl, v0 = .105 + i * .002, dv = .075 - i * .0022, sg = N(u0, v0 + dv / 2).y > 0 ? 1 : -1, at = (u, v, h) => P(u, v).addScaledVector(N(u, v), h * sg); dark.push(grid((b, w) => at(u0 + du * (.35 + .75 * b), v0 + dv * w, .0018), 1, n(6, 2))); paint.push(...sheet((b, w) => at(u0 + du * b * .92, v0 + dv * w, .001 + .0095 * b * b * pow(sin(PI * cl(w, .04, .96)), .4)), 3, n(6, 2), .0022)); }
    // 언더컷 앞 바지보드와 플로어 펜스
    for (let i = 0; i < (M ? 4 : 2); i++) { const x0 = .3 + i * .095, L = .52 - i * .05; carbon.push(...sheet((u, v) => { const z = -1.03 + i * .045 + u * L; return V(s * (x0 + (.05 + i * .035) * u + .035 * i * u * u + .03 * v * v), mix(.05, max(.07, roofY(z) - .004) + (i === 3 ? .012 : 0), v), z + .05 * v); }, n(12), n(6, 2), .007)); }
    if (M) { // 플로어 가장자리 날개, 스테이
      carbon.push(...sheet((u, v) => { const z = mix(-.42, .82, u); return V(s * (EDGE(z) + .004 + .03 * v), .058 + .05 * v * v + .012 * u, z); }, n(24), 3, .005), ...sheet((u, v) => { const z = mix(.86, 1.2, u); return V(s * (EDGE(z) + .012 + .02 * v - .02), .09 + .05 * v, z); }, n(8), 3, .005));
      for (const z of [-.3, .0, .3, .6]) metal.push(box(.05, .004, .012, s * (EDGE(z) - .005), .092, z)); metal.push(arm(V(s * .52, .24, .82), V(s * .76, .085, .86), .006, .004, 6)); carbon.push(...sheet((u, v) => V(s * (.63 + .06 * u), .085 + .075 * v * (1 - .4 * u), mix(-.1, .35, u) + .08 * v), n(8), 3, .005));
    }
    // 미러
    const mx = s * .585, my = .702, mz = -.42; paint.push(ell(mx, my, mz, .108, .037, .055, n(24, 8), n(14, 5))); carbon.push(box(.19, .062, .012, mx, my, mz + .052)); metal.push(box(.168, .044, .004, mx, my, mz + .0595));
    carbon.push(...sheet((u, v) => V(s * mix(.305, .5, u), mix(.585, .685, u * u * .6 + u * .4), mz - .03 + .06 * v), n(8), 2, .006), ...sheet((u, v) => V(s * (.655 + .012 * u - .02 * u * u), mix(.53, .69, u), mz - .015 + .055 * v), n(6), 2, .006));
    if (M) carbon.push(...sheet((u, v) => V(s * mix(.3, .43, u), .6 + .028 * u, -.62 + .05 * v + .02 * u), 4, 2, .004));
  }
  // 플로어 본판
  carbon.push(...sheet((u, v) => { const z = mix(-1.0, 2.02, u), t = (v - .5) * 2, a = abs(t), e = EDGE(z), y = mix(roofY(z) * .55 + .03, roofY(z), sm(0, .45, a)) - .1 * sm(-.5, -.95, z) * sm(.8, 1, a) + .018 * sm(.93, 1, a) * sm(-.4, 0, z); return V(t * e, y, z); }, n(56), n(28, 8), .01));
  carbon.push(box(.3, .016, 2.9, 0, .042, .42)); if (M) for (const [x, z] of [[0, -.95], [.08, .5], [-.08, .5], [0, 1.6]]) metal.push(box(.09, .004, .12, x, .033, z));
  // T-트레이
  carbon.push(...sheet((u, v) => V((v - .5) * mix(.16, .3, u), .06 + .05 * u, mix(-1.22, -.95, u)), 4, n(8, 2), .01)); if (M) carbon.push(...S2.map(s => sheet((u, v) => V(s * (.1 + .08 * u), mix(.07, .24, v), mix(-1.2, -.8, u) + .12 * v), 5, 3, .005)));
  // 디퓨저
  const dy = z => .062 + .265 * pow(cl((z - 1.62) / .68), 1.7), dx = z => .5 + .03 * cl((z - 1.62) / .68);
  carbon.push(...sheet((u, v) => { const z = mix(1.62, 2.3, u), t = (v - .5) * 2, a = abs(t); return V(t * dx(z), dy(z) - .05 * u * pow(a, 8), z); }, n(14), n(28, 8), .01), ...sheet((u, v) => { const t = (v - .5) * 2; return V(t * .53, .327 - .05 * pow(abs(t), 8) + .028 * u, 2.3 + .02 * u); }, 2, n(28, 8), .005));
  for (const s of S2) { for (const x of M ? [.125, .235, .355] : [.25]) carbon.push(...sheet((u, v) => { const z = mix(1.7, 2.33, u); return V(s * (x + .05 * u * u + .02 * v), mix(.045 + .03 * u * u, dy(min(2.3, z)) - .002, v), z); }, n(12), n(4, 2), .006)); carbon.push(...sheet((u, v) => { const z = mix(1.5, 2.33, u); return V(s * (.505 + .03 * u * u), mix(.035 + .03 * u * u, max(.085, dy(min(2.3, z)) - .03), v), z); }, n(12), n(4, 2), .008)); if (M) carbon.push(...sheet((u, v) => V(s * mix(.5, .56, v), .11 + .05 * u + .03 * v, mix(1.95, 2.28, u)), 5, 2, .005)); }
  // 앞날개 고정부
  fwC.push(...foil(FW(.082, -2.76, .185, .05, .085, .012), n(44, 10), n(18, 8)), ...foil(FW(.112, -2.625, .15, .2, .08, .03, .006), n(44, 10), n(18, 8)));
  for (const s of S2) {
    fwP.push(...sheet((u, v) => { const z = mix(-2.68 + .12 * v, -2.12 + .03 * v, u), w = mix(.215 + .06 * u, .3, u); return V(s * (.895 + .055 * u * u + .035 * pow(1 - v, 5) - .02 * v * (1 - u)), .045 + v * w * (1 - .15 * pow(1 - u, 3)), z); }, n(20, 4), n(14, 4), .009));
    fwC.push(...sheet((u, v) => { const z = mix(-2.64, -2.12, u); return V(s * (.86 + .1 * v + .05 * u * u), .042 + .018 * v * v, z); }, n(10), 4, .006)); if (M) fwC.push(...sheet((u, v) => V(s * (.905 + .05 * u * u + .062 * v * (1 - .3 * u)), .115 + .1 * u * u + .012 * v, mix(-2.52, -2.17, u)), n(12), 3, .006));
    if (M) for (const x of [.24, .46, .68]) fwC.push(...sheet((u, v) => { const z = mix(-2.66, -2.44, u) + .13 * pow(x / .9, 1.5); return V(s * x, .085 + .055 * u + mix(-.012, .03, v), z); }, 3, 1, .004));
    fwP.push(...sheet((u, v) => V(s * (.062 + .012 * v), mix(.1, .19, v), mix(-2.62, -2.42, u) + .03 * v), 4, 2, .01));
    if (M) { carbon.push(ell(s * .125, .34, -1.98, .02, .02, .05, n(12, 6), n(8, 4))); dark.push(ell(s * .128, .34, -2.024, .012, .012, .01, 8, 6)); } // 노즈 카메라
  }
  // 뒷날개: 안쪽으로 말리는 엔드플레이트
  for (const s of S2) {
    const R = .085, LE = tab([0, 2.02], [.35, 2.1], [.62, 2.02], [.8, 1.985], [1, 2.01]), TE = tab([0, 2.24], [.25, 2.4], [.45, 2.475], [1, 2.455]);
    paint.push(...sheet((u, v) => { const z = mix(LE(v), TE(v), u), top = wy(z) + .012, k = .78; if (v < k) return V(s * (.5 - .055 * pow(1 - v / k, 2)), mix(.31 + .06 * u, top - R, v / k), z); const a = (v - k) / (1 - k) * PI / 2; return V(s * (.5 - R + R * cos(a)), top - R + R * sin(a), z); }, n(18, 4), n(28, 8), .008));
    if (M) for (let i = 0; i < 3; i++) dark.push(box(.0095, .006, .13 - i * .02, s * .5, .6 + i * .028, 2.36, -.25)); // 엔드플레이트 슬롯
    // 스완넥 지지대
    carbon.push(...sheet((u, v) => { const t = u, z = t < .75 ? mix(2.06, 2.0, t / .75) - .05 * sin(t / .75 * PI) : 2.0 + .16 * (t - .75) / .25, y = t < .75 ? mix(.37, .85, t / .75) : .85 + .02 * sin((t - .75) * 4 * PI) - .01 * (t - .75) * 4, w = mix(.09, .045, cl(t * 1.3)); return t < .75 ? V(s * .07, y, z + (v - .5) * w) : V(s * .07, y + (v - .5) * w, z); }, n(24, 6), 2, .013));
  }
  carbon.push(...foil(u => { const t = (u - .5) * 2, a = abs(t); return { x: t * .425, y: .8 - .02 * cos(t * PI / 2) + .012 * sm(.8, 1, a), z: 2.005 + .012 * a, chord: .285, ang: .13, th: .075, cam: .085 }; }, n(28, 6), n(22, 8)));
  // 빔윙 2단
  carbon.push(...foil(u => { const t = (u - .5) * 2; return { x: t * .46, y: .385 + .03 * cos(t * PI / 2), z: 2.08, chord: .13, ang: .2, th: .08 }; }, n(18, 4), n(14, 6))); if (M) carbon.push(...foil(u => { const t = (u - .5) * 2; return { x: t * .46, y: .425 + .03 * cos(t * PI / 2), z: 2.19, chord: .12, ang: .5, th: .08 }; }, n(18, 4), n(14, 6)));
  // 충돌 구조물, 배기, 기어박스
  carbon.push(...both([[1.9, 0, .32, .13, .1, .11, 3, .1, .2], [2.15, 0, .322, .085, .07, .075, 3.4, .1, .2], [2.4, 0, .325, .062, .056, .06, 4, .05, .05], [2.43, 0, .325, .06, .054, .058, 4, .05, .05]], n(12), n(16, 5)), box(.115, .105, .008, 0, .323, 2.43)); if (M) metal.push(tube([[.0, .235, 2.32], [0, .215, 2.38], [0, .235, 2.42]], .007, 8, 6));
  metal.push(cylZ(.057, .054, .3, 0, .475, 2.16, n(28, 10), true)); dark.push(cylZ(.05, .05, .3, 0, .475, 2.158, n(28, 10), true), new THREE.CircleGeometry(.05, n(20, 8)).translate(0, .475, 2.1)); metal.push(new THREE.TorusGeometry(.0535, .0045, n(8, 4), n(28, 10)).translate(0, .475, 2.31)); if (M) for (const s of S2) { metal.push(cylZ(.016, .016, .26, s * .05, .42, 2.15, n(14, 6), true)); dark.push(new THREE.CircleGeometry(.014, 10).translate(s * .05, .42, 2.275)); }
  // 헤일로
  const hp = [[.15, .665, .72], [.235, .715, .6], [.29, .775, .42], [.296, .822, .2], [.272, .85, -.02], [.2, .868, -.22], [.1, .884, -.33], [0, .887, -.36]], hal = [...hp, ...hp.slice(0, -1).reverse().map(p => [-p[0], p[1], p[2]])]; paint.push(tube(hal, u => .024 + .008 * sm(.35, .5, .5 - abs(u - .5)), n(76, 18), n(16, 6), .88));
  carbon.push(grid((u, v) => { const a = v * PI * 2, c = cos(a), y = mix(.6, .872, u), w = mix(.06, .036, u); return V(sin(a) * .0145 * (1 + .3 * -c), y, mix(-.56, -.355, pow(u, .85)) + c * w); }, n(12), n(16, 6)));
  if (M) { for (const s of S2) carbon.push(...sheet((u, v) => { const a = mix(.12, .8, u), x = .285 * sin(a * 1.45), z = -.36 + .36 * (1 - cos(a * 1.45)); return V(s * x * (1 + .06 * v), .902 - .02 * a + .01 * v, z - .02 + .035 * v); }, n(14), 2, .004)); metal.push(...S2.flatMap(s => [.4, .5].map(z => cylX(.007, .007, .012, s * .315, .79 - (z - .4) * .25, z, 8)))); }
  // 서스펜션 (앞 푸시로드, 뒤 풀로드)
  for (const s of S2) {
    const F = -AX, L = (a, b, w, h) => carbon.push(arm(V(s * a[0], a[1], a[2]), V(s * b[0], b[1], b[2]), w, h, n(12, 6)));
    L([.12, .425, F - .26], [.67, .505, F + .02], .03, .0085); L([.17, .47, F + .34], [.67, .505, F + .05], .03, .0085); L([.15, .3, F - .2], [.68, .19, F - .01], .032, .009); L([.18, .27, F + .42], [.68, .19, F + .04], .032, .009); L([.18, .5, F + .12], [.665, .235, F + .01], .019, .0115); L([.14, .39, F - .17], [.67, .4, F - .12], .021, .008);
    L([.14, .43, AX - .42], [.6, .5, AX - .04], .03, .0095); L([.09, .42, AX + .22], [.6, .5, AX + .03], .028, .0095); L([.18, .2, AX - .42], [.6, .2, AX - .03], .032, .0095); L([.09, .24, AX + .24], [.6, .2, AX + .05], .03, .0095); L([.16, .19, AX - .2], [.6, .46, AX - .02], .02, .011); L([.09, .3, AX + .14], [.6, .32, AX + .13], .02, .008); L([.08, .335, AX], [.62, .355, AX], .024, .024); if (M) metal.push(cylX(.036, .03, .05, s * .15, .338, AX, n(16, 6)));
    // 브레이크 드럼과 덕트
    for (const [x0, w, z, sg] of [[.66, .12, F, 1], [.57, .16, AX, 1]]) { carbon.push(cylX(.2, .2, w, s * (x0 + w / 2), WR, z, n(36, 10), true)); dark.push(new THREE.CircleGeometry(.2, n(36, 10)).rotateY(PI / 2).translate(s * (x0 + .002), WR, z)); if (M) carbon.push(new THREE.TorusGeometry(.198, .006, 5, n(36, 10)).rotateY(PI / 2).translate(s * x0, WR, z)); }
    { const c = V(s * .635, .4, F - .235), rg = v => { const a = v * PI * 2; return V(c.x + sign(cos(a)) * pow(abs(cos(a)), .6) * .026, c.y + sign(sin(a)) * pow(abs(sin(a)), .7) * .085, c.z + .04 * sin(a)); }, a = inlet(rg, c, .8, .005, .1, n(20, 8), .8); carbon.push(a.lip, grid((u, v) => rg(v).sub(c).multiplyScalar(1 - .25 * u).add(c).add(V(s * .02 * u, 0, .19 * u)), n(6, 2), n(20, 8))); dark.push(a.tun, a.back); }
    if (M) { for (let i = 0; i < (H ? 6 : 3); i++) { const y = .13 + i * (H ? .075 : .15); carbon.push(...sheet((u, v) => V(s * mix(.575, .5 + .012 * i, v), y + .05 * u * u + .01 * v, mix(AX - .13, AX + .17, u) + .02 * v), n(8), 2, .004)); } carbon.push(...sheet((u, v) => V(s * (.505 + .02 * u), mix(.12, .56, v), mix(AX - .12, AX + .02, u) + .04 * v), 4, n(8), .005)); carbon.push(...sheet((u, v) => V(s * mix(.655, .595, v), .16 + .03 * u + .008 * v, mix(F - .16, F + .18, u)), n(8), 2, .005), ...sheet((u, v) => V(s * mix(.655, .61, v), .545 + .02 * u, mix(F - .1, F + .14, u)), n(8), 2, .005)); }
  }
  // 상단 카메라, 안테나, 피토관, 점프 잭
  carbon.push(ell(0, .995, .66, .03, .026, .085, n(18, 6), n(12, 4)), ...S2.map(s => ell(s * .065, .995, .655, .042, .017, .045, n(16, 6), n(10, 4))), arm(V(0, .91, .68), V(0, .985, .67), .03, .009)); dark.push(...S2.map(s => ell(s * .068, .995, .616, .02, .01, .012, 10, 6)));
  if (M) { metal.push(arm(V(0, .6, -.86), V(0, .72, -.84), .004, .003, 6), arm(V(0, .717, -.93), V(0, .717, -.83), .003, .003, 6)); carbon.push(arm(V(0, .52, -1.2), V(0, .64, -1.17), .012, .003, 6), arm(V(.03, .85, .85), V(.03, 1.0, .88), .006, .002, 6)); }
  return { paint: merge(paint, 'paint'), carbon: merge(carbon), dark: merge(dark), metal: merge(metal), fwP: merge(fwP, 'paint'), fwC: merge(fwC) };
}
function flaps(q) {
  const n = (x, m = 3) => max(m, round(x * q)), ff = [], rf = [];
  ff.push(...foil(FW(.152, -2.51, .135, .42, .075, .035, .012), n(44, 10), n(16, 8)), ...foil(FW(.2, -2.41, .125, .62, .07, .045, .035), n(44, 10), n(16, 8)));
  rf.push(...foil(u => { const t = (u - .5) * 2; return { x: t * .408, y: .853 - .012 * cos(t * PI / 2), z: 2.285, chord: .172, ang: .56, th: .075, cam: .07 }; }, n(28, 6), n(20, 8)), ...sheet((u, v) => V((u - .5) * .816, .94 + .014 * v - .012 * cos((u - .5) * PI), 2.43 + .004 * v), n(28, 6), 1, .003)); if (q > .3) rf.push(ell(0, .885, 2.31, .016, .02, .07, 12, 8)); // DRS 구동부
  const f = merge(ff, 'flap'), r = merge(rf, 'flap'); f.translate(-FPIV.x, -FPIV.y, -FPIV.z); r.translate(-RPIV.x, -RPIV.y, -RPIV.z); return { ff: f, rf: r };
}
// ---- 바퀴: 바깥쪽 = +x ------------------------------------------
export const RIM = .232;
function wheel(w, q) {
  const seg = max(20, round(72 * q)), hw = w / 2, R = WR, r = RIM, H = q > .9, lathe = pts => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[1], p[0])), seg); g.rotateZ(-PI / 2); return g; };
  // 옆면(바깥) 단면: [x, 반지름]
  const wall = [[hw - .016, r - .002], [hw - .006, r + .006], [hw - .001, r + .014], [hw + .003, r + .03], [hw + .0045, r + .055], [hw + .001, R - .04], [hw - .009, R - .02], [hw - .022, R - .0075], [hw - .036, R - .0022]], tr = [[hw - .036, R - .0022], [hw * .5, R - .0002], [0, R], [-hw * .5, R - .0002], [-hw + .036, R - .0022]];
  const side = lathe(wall); { const p = side.attributes.position, uv = side.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, .5 - p.getZ(i) / R * .5, .5 + p.getY(i) / R * .5); }
  const tread = lathe(tr); { const uv = tread.attributes.uv, p = tread.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * 9, .5 + p.getX(i) / w); }
  const inner = lathe(wall.map(p => [-p[0], p[1]])), dark = [], metal = [], rim = [];
  dark.push(inner, new THREE.CylinderGeometry(r - .006, r - .006, w - .03, seg, 1, true).rotateZ(PI / 2), new THREE.CircleGeometry(r, seg).rotateY(PI / 2).translate(-hw + .045, 0, 0));
  rim.push(lathe([[hw - .014, r + .003], [hw - .006, r - .001], [hw - .006, r - .007], [hw - .016, r - .011], [hw - .05, r - .017], [hw - .075, r - .03]]));
  if (H || q > .3) { // 10개 Y자 스포크
    for (let k = 0; k < 10; k++) for (const s of S2) { const a0 = k * PI / 5; rim.push(...sheet((u, v) => { const rr = mix(.042, r - .012, u), sp = s * (.05 + .1 * sm(.25, 1, u)), ww = mix(.0125, .0095, u), a = a0 + sp, x = hw - .052 + .036 * sm(.1, 1, u) - .006 * sin(u * PI); const t = (v - .5) * 2 * ww; return V(x - abs(t) * .25, sin(a) * rr + cos(a) * t, cos(a) * rr - sin(a) * t); }, H ? 9 : 3, 2, .01)); }
    rim.push(lathe([[hw - .03, .024], [hw - .034, .046], [hw - .05, .056], [hw - .075, .058]]));
    metal.push(lathe([[hw - .004, .012], [hw + .002, .017], [hw - .004, .026], [hw - .028, .032], [hw - .032, .036]])); dark.push(new THREE.CircleGeometry(.013, 12).rotateY(PI / 2).translate(hw - .008, 0, 0));
  }
  const disc = lathe([[hw - .1, .162], [hw - .076, .162], [hw - .076, .085]]); { const p = disc.attributes.position, uv = disc.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, .5 + p.getZ(i) / .33, .5 + p.getY(i) / .33); }
  for (const g of [side, tread, disc]) g.computeBoundingSphere(); return { side, tread, disc, dark: merge(dark), metal: metal.length ? merge(metal) : null, rim: merge(rim), hw };
}
export const LEVELS = [1, .5, .24];
export const buildCarGeo = q => ({ body: body(q), ...flaps(q), wf: wheel(.29, q), wr: wheel(.385, q) });
