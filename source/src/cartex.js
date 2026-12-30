// 차량 도장, 재질, 텍스처. 전부 캔버스로 그림(공식 로고, 스폰서 아트 없음)
import * as THREE from 'three';
import { Z0, Z1, H1 } from './cargeo.js';
import { TYRES } from './cartyres.js';
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, srgb = true, rep) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
const F = '"Barlow Condensed", "Arial Narrow", sans-serif', rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4711);
// 아틀라스 좌표: 옆면 [z, y], 윗면 [z, x]
function atlas(x, W) {
  const pz = W / (Z1 - Z0), py = W / 4 / H1, px = W / 4, Q = W / 4;
  const side = s => ({ s, X: z => (s > 0 ? Z1 - z : z - Z0) * pz, Y: y => (s > 0 ? Q : 2 * Q) - y * py, kx: pz, ky: py, clip: [0, s > 0 ? 0 : Q, W, Q] }), top = { s: 0, X: z => (z - Z0) * pz, Y: v => 3 * Q - v * px, kx: pz, ky: px, clip: [0, 2 * Q, W, 2 * Q] };
  const kit = A => ({ ...A, poly(c, ...p) { x.fillStyle = c; x.beginPath(); p.forEach(([z, y], i) => i ? x.lineTo(A.X(z), A.Y(y)) : x.moveTo(A.X(z), A.Y(y))); x.fill(); }, line(c, w, ...p) { x.strokeStyle = c; x.lineWidth = w * W / 2048; x.lineJoin = 'round'; x.beginPath(); p.forEach(([z, y], i) => i ? x.lineTo(A.X(z), A.Y(y)) : x.moveTo(A.X(z), A.Y(y))); x.stroke(); },
    dot(c, z, y, r) { x.fillStyle = c; x.beginPath(); x.ellipse(A.X(z), A.Y(y), r * A.kx, r * A.ky, 0, 0, 7); x.fill(); },
    // h = 글자 높이(m), rot: 1 = 앞에서 읽힘, -1 = 뒤에서 읽힘
    text(s, z, y, h, c, { it = 1, ls = 0, rot = 0, wt = 800, sq = 1, fl = 1 } = {}) { x.save(); x.translate(A.X(z), A.Y(y)); x.scale(A.kx / 400, A.ky / 400); x.rotate(rot * Math.PI / 2); x.scale(sq, fl); x.font = `${it ? 'italic ' : ''}${wt} ${h * 400 * 1.38}px ${F}`; x.letterSpacing = ls * h * 400 + 'px'; x.fillStyle = c; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 0, 0); x.restore(); } });
  const run = (A, f) => { x.save(); x.beginPath(); x.rect(...A.clip); x.clip(); f(kit(A)); x.restore(); }; return { sides: f => { run(side(1), f); run(side(-1), f); }, top: f => run(top, f) };
}
// 패널 이음선과 고정 나사: 도장과 요철 텍스처가 함께 씀
const LS = [[[-1.3, .25], [-1.3, .63]], [[-1.3, .43], [-.52, .43]], [[-2.36, .1], [-2.33, .34]], [[.6, .97], [.6, .63], [1.15, .545], [2.1, .4]], [[1.02, .57], [1.06, .95]], [[1.52, .47], [1.58, .8]], [[-.33, .565], [.55, .52], [1.5, .37]], [[.32, .2], [.3, .54]], [[1.12, .2], [1.08, .45]], [[2.0, .47], [2.46, .5]], [[2.03, .7], [2.46, .7]], [[-2.6, .115], [-2.13, .115]]];
const LT = [[[-1.3, -.24], [-1.3, .24]], [[-1.3, .15], [-.52, .19]], [[-1.3, -.15], [-.52, -.19]], [[-2.36, -.12], [-2.36, .12]], [[-.86, -.08], [-.86, .08], [-.62, .08], [-.62, -.08], [-.86, -.08]], [[1.03, -.24], [1.03, .24]], [[-.33, .4], [.4, .43], [1.3, .3]], [[-.33, -.4], [.4, -.43], [1.3, -.3]], [[.34, .3], [.34, .72]], [[.34, -.3], [.34, -.72]]];
const along = (p, st, f) => { for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / st)); for (let k = 0; k <= n; k++) f(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); } };
const twill = (a, b, n = 4) => cv(n * 4, n * 4, x => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 4 < 2 ? a : b; x.fillRect(i * n, j * n, n, n); } });
export function livery(team, num, W = 2048) {
  const code = (team.dr || []).find(d => d[2] === num)?.[0] || '', t1 = team.t1 || '#fff', nf = n => Math.min(1, 7.5 / n.length), dk = team.c4 || '#0e0f11';
  return tex(cv(W, W, x => {
    x.fillStyle = team.c1; x.fillRect(0, 0, W, W); const A = atlas(x, W), pat = x.createPattern(twill('#1b1c1f', '#0c0d0e', Math.max(1, W / 1024)), 'repeat');
    A.sides(k => {
      const g = x.createLinearGradient(0, k.Y(1), 0, k.Y(.1)); g.addColorStop(0, 'rgba(255,255,255,.05)'); g.addColorStop(.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.3)'); x.fillStyle = g; x.fillRect(...k.clip);
      k.poly(team.c2, [1.2, 1.05], [1.78, 1.05], [1.44, .5], [1.4, .3], [1.0, .3], [1.07, .5]); k.poly(team.c3, [1.78, 1.05], [1.86, 1.05], [1.52, .5], [1.48, .3], [1.4, .3], [1.44, .5]);
      k.poly(team.c2, [-2.25, .325], [-1.0, .515], [-.5, .54], [-.5, .553], [-1.0, .533], [-2.25, .35]);
      k.poly(pat, [-1.6, 0], [1.96, 0], [1.96, .24], [1.2, .2], [.3, .215], [-.3, .285], [-.75, .3], [-1.6, .2]); k.poly(team.c2, [-.3, .285], [.3, .215], [1.2, .2], [1.96, .24], [1.96, .252], [1.2, .213], [.3, .229], [-.3, .3]);
      k.poly(pat, [1.94, 0], [2.6, 0], [2.6, .6], [1.94, .66]); k.poly(team.c2, [1.94, .66], [2.6, .6], [2.6, .613], [1.94, .673]);
      k.poly(pat, [-2.9, 0], [-2.05, 0], [-2.05, .115], [-2.9, .115]); k.poly(team.c2, [-2.6, .27], [-2.1, .235], [-2.1, .247], [-2.6, .282]);
      k.text(num, 1.36, .71, .135, team.t2 || team.c1); k.text(team.name, .42, .39, .112, t1, { ls: .1, sq: nf(team.name) }); k.text(num, -1.62, .425, .085, t1); k.text(team.short, 2.235, .77, .085, t1, { sq: .82 * nf(team.short) }); k.text(team.short, -2.33, .19, .05, t1, { sq: .9 * nf(team.short) });
      k.text(code, .8, .8, .042, t1, { ls: .12 }); k.text(team.short, -.95, .475, .038, t1, { ls: .2, wt: 700 });
      // 안전 표시: 소화기 E, 전원 차단
      k.dot('#fff', .47, .645, .02); k.dot('#d3141f', .47, .645, .0165); k.text('E', .47, .645, .022, '#fff', { it: 0 }); k.poly('#fff', [.505, .628], [.555, .628], [.53, .668]); k.poly('#1a55c8', [.512, .632], [.548, .632], [.53, .661]); k.line('#fff', 2, [.533, .654], [.527, .645], [.533, .645], [.528, .636]);
      for (const p of LS) { k.line('rgba(0,0,0,.6)', 2.2, ...p); k.line('rgba(255,255,255,.12)', 1, ...p.map(([a, b]) => [a + .004, b - .004])); along(p, .085, (a, b) => { k.dot('rgba(0,0,0,.6)', a + .016, b + .014, .0052); k.dot('rgba(215,218,225,.85)', a + .016, b + .014, .0032); }); }
    });
    A.top(k => {
      k.poly(team.c2, [1.12, -.4], [1.12, .4], [1.5, .4], [1.56, 0], [1.5, -.4]); k.poly(team.c3, [1.5, .4], [1.56, 0], [1.5, -.4], [1.59, -.4], [1.65, 0], [1.59, .4]);
      for (const s of [1, -1]) { k.poly(team.c2, [-2.3, s * .115], [-1.3, s * .185], [-.55, s * .26], [-.55, s * .272], [-1.3, s * .2], [-2.3, s * .135]); k.poly(pat, [-2.9, s * .1], [-2.35, s * .1], [-2.27, s * 1], [-2.9, s * 1]); }
      k.poly(dk, [-.52, -.05], [-.52, .05], [-.46, .05], [-.46, -.05]); k.text(num, -1.92, 0, .17, t1, { rot: 1, it: 0 }); k.text(team.short, -1.05, 0, .05, t1, { rot: 1, ls: .1 });
      k.poly(team.c1, [1.96, -1], [1.96, 1], [2.6, 1], [2.6, -1]); k.text(team.name, 2.362, 0, .092, t1, { rot: 1, ls: .28, sq: 1.25 * nf(team.name) }); k.poly(team.c1, [-2.9, -1], [-2.9, 1], [-2.735, 1], [-2.735, -1]); k.text(team.name, -2.822, 0, .085, t1, { rot: -1, fl: -1, ls: .28, sq: 1.25 * nf(team.name) }); k.line(team.c2, 4, [2.425, -.42], [2.425, .42]);
      for (const p of LT) { k.line('rgba(0,0,0,.6)', 2.2, ...p); along(p, .085, (a, b) => { k.dot('rgba(0,0,0,.6)', a + .015, b + .013, .0052); k.dot('rgba(215,218,225,.85)', a + .015, b + .013, .0032); }); }
    });
  }));
}
let _d, _dr, _s, _m; const hel = new Map();
export function detailTex() { // R = 요철, G = 거칠기
  return _d ||= tex(cv(2048, 2048, (x, W) => { x.fillStyle = 'rgb(128,150,128)'; x.fillRect(0, 0, W, W); for (let i = 0; i < 900; i++) { const g = 135 + rnd() * 45 | 0; x.fillStyle = `rgba(128,${g},128,.25)`; x.beginPath(); x.ellipse(rnd() * W, rnd() * W, 20 + rnd() * 90, 8 + rnd() * 30, 0, 0, 7); x.fill(); }
    const A = atlas(x, W), f = L => k => { for (const p of L) { k.line('rgb(20,230,128)', 3, ...p); along(p, .085, (a, b) => k.dot('rgb(70,110,128)', a + .016, b + .014, .005)); } }; A.sides(f(LS)); A.top(f(LT)); }), false);
}
export function dropTex() { // 물방울 노멀
  return _dr ||= tex(cv(512, 512, (x, W) => { const im = x.createImageData(W, W), d = im.data; for (let i = 0; i < W * W; i++) { d[i * 4] = d[i * 4 + 1] = 128; d[i * 4 + 2] = d[i * 4 + 3] = 255; }
    for (let n = 0; n < 900; n++) { const r = 1.6 + 7 * Math.pow(rnd(), 5) + rnd() * 1.4, cx = rnd() * W, cy = rnd() * W, e = .8 + rnd() * .5; for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r * e); i <= r * e; i++) { const a = i / (r * e), b = j / r, l = Math.hypot(a, b); if (l > 1) continue; const o = (((cy + j | 0) + W) % W * W + ((cx + i | 0) + W) % W) * 4, k = Math.pow(l, 1.4); d[o] = 128 + 120 * k * a / (l + 1e-6); d[o + 1] = 128 - 120 * k * b / (l + 1e-6); d[o + 2] = 128 + 127 * Math.sqrt(Math.max(0, 1 - k * k * .88)); } } x.putImageData(im, 0, 0); }), false, [16, 12]);
}
// 운전대 화면. draw(기어, 속도, 배터리 0~1)
export function screenTex() { if (_s) return _s; const c = cv(256, 148, () => { }), x = c.getContext('2d'); _s = tex(c); let last; _s.draw = (gear = '-', kmh = 0, bat = 1) => { const k = gear + '|' + (kmh | 0) + '|' + (bat * 100 | 0); if (k === last) return; last = k; x.fillStyle = '#050608'; x.fillRect(0, 0, 256, 148); const t = (s, X, Y, p, c) => { x.font = `800 ${p}px ${F}`; x.fillStyle = c; x.textAlign = 'center'; x.fillText(s, X, Y); }; x.fillStyle = '#12301c'; x.fillRect(6, 8, 74, 58); x.fillStyle = '#14233d'; x.fillRect(176, 8, 74, 58); t(gear, 128, 104, 112, '#fff'); t('KM/H', 43, 27, 17, '#7fbf93'); t(kmh | 0, 43, 60, 36, '#8dffb0'); t('BAT', 213, 27, 17, '#86a5d6'); t((bat * 100 | 0) + '%', 213, 60, 34, '#a9ccff'); x.fillStyle = '#23262c'; x.fillRect(10, 122, 236, 14); x.fillStyle = bat > .25 ? '#ffd21f' : '#ff4030'; x.fillRect(10, 122, 236 * Math.min(1, Math.max(0, bat)), 14); _s.needsUpdate = true; }; _s.draw(); return _s; }
export function helmetTex(c, team, num) { const k = c + team.id + num; if (!hel.has(k)) hel.set(k, tex(cv(1024, 512, (x, W, H) => { // u 0 = 뒤, .5 = 앞
  x.fillStyle = c; x.fillRect(0, 0, W, H); const band = (col, y0, y1, a) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i <= 64; i++) x.lineTo(i / 64 * W, y0 * H + Math.cos(i / 64 * Math.PI * 2) * a * H); for (let i = 64; i >= 0; i--) x.lineTo(i / 64 * W, y1 * H + Math.cos(i / 64 * Math.PI * 2) * a * H); x.fill(); };
  band(team.c1, 0, .2, .02); band('#fff', .2, .225, .02); band(team.c3, .72, .8, -.05); band('#101114', .8, 1.1, -.05); band('#fff', .7, .72, -.05); x.fillStyle = '#101114'; for (const u of [.25, .75]) { x.beginPath(); x.moveTo((u - .1) * W, .34 * H); x.lineTo((u + .06) * W, .3 * H); x.lineTo((u + .1) * W, .36 * H); x.lineTo((u - .06) * W, .4 * H); x.fill(); }
  x.font = `italic 800 110px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#101114'; for (const u of [0, 1]) x.fillText(num, u * W, .53 * H); }))); return hel.get(k); }
// 정점에 구워 둔 가려짐을 간접광과 반사에 적용
export function aoPatch(m) { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao;varying float vCarAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarAo=ao;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCarAo;').replace('#include <aomap_fragment>', `#include <aomap_fragment>
{float A=vCarAo*vCarAo*(3.-2.*vCarAo);float nv=saturate(dot(geometryNormal,geometryViewDir));float so=saturate(pow(nv+A,exp2(-6.*material.roughness-1.))-1.+A);reflectedLight.indirectDiffuse*=A;reflectedLight.indirectSpecular*=so;
float dk=mix(.25,1.,smoothstep(.05,.55,vCarAo));reflectedLight.directDiffuse*=dk;reflectedLight.directSpecular*=dk;
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect*=mix(so,1.,.1);clearcoatSpecularDirect*=dk;
#endif
}`); }; m.customProgramCacheKey = () => 'carAO'; return m; }
export function getMats() {
  if (_m) return _m; const std = o => new THREE.MeshStandardMaterial({ side: 2, ...o }), P = Math.PI;
  const carbonT = tex(cv(256, 256, x => { for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const w = (i + j) % 4 < 2, X = i * 16, Y = j * 16, g = w ? x.createLinearGradient(X, 0, X + 16, 0) : x.createLinearGradient(0, Y, 0, Y + 16), v = w ? 34 : 19; g.addColorStop(0, `rgb(${v - 9},${v - 9},${v - 8})`); g.addColorStop(.5, `rgb(${v + 5},${v + 5},${v + 7})`); g.addColorStop(1, `rgb(${v - 9},${v - 9},${v - 8})`); x.fillStyle = g; x.fillRect(X, Y, 16, 16); } }), true, [1, 1]);
  const side = {}, tread = {}, NAME = { S: 'SOFT', M: 'MEDIUM', H: 'HARD', I: 'INTERMEDIATE', W: 'FULL WET' };
  for (const k in TYRES) {
    const t = tex(cv(1024, 1024, x => { x.fillStyle = '#121315'; x.fillRect(0, 0, 1024, 1024); x.translate(512, 512); const arc = (r, a, b, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, a, b); x.stroke(); };
      for (const [r, w, c] of [[345, 5, '#1f2023'], [360, 2, '#292a2d'], [420, 2, '#08090a'], [424, 2, '#26272a'], [492, 3, '#08090a'], [496, 2, '#232427']]) arc(r, 0, 7, w, c); for (let i = 0; i < 180; i++) { x.save(); x.rotate(i * P / 90); x.fillStyle = '#1a1b1d'; x.fillRect(-1.5, -506, 3, 12); x.restore(); }
      const write = (s, r, a, px, c, sp) => { x.font = `800 ${px}px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c; const w = [...s].map(q => x.measureText(q).width + sp), T = w.reduce((p, q) => p + q, 0); let o = -T / 2; [...s].forEach((q, i) => { x.save(); x.rotate(a + (o + w[i] / 2) / r); x.fillText(q, 0, -r); x.restore(); o += w[i]; }); return T / r; };
      for (const a of [0, P]) { const c = TYRES[k].c, L = write(NAME[k], 457, a, 58, c, 5) / 2 + .07, b = a - P / 2; arc(470, b + L, b + P - L, 13, c); arc(451, b + L + .05, b + P - L - .05, 5, c); write('305/720-18   F1', 390, a + P / 2, 25, '#8b8d92', 2); } }));
    side[k] = std({ map: t, roughness: .62, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .045 });
    const wet = k === 'I' || k === 'W', N = 512, draw = (bg, gr, mk) => cv(N, N, x => { x.fillStyle = bg; x.fillRect(0, 0, N, N); const s = (rnd2 => () => (rnd2 = rnd2 * 16807 % 2147483647) / 2147483647)(99); for (let i = 0; i < 5000; i++) { x.fillStyle = mk(s()); x.fillRect(s() * N, s() * N, 2 + s() * (wet ? 3 : 14), 1 + s() * 2); } if (!wet) { for (const y of [.13, .87]) { const g = x.createLinearGradient(0, (y - .07) * N, 0, (y + .07) * N); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(90,86,82,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N); } return; }
      x.strokeStyle = gr; x.lineCap = 'round'; const st = (w, ...p) => { x.lineWidth = w; for (const d of [-N, 0, N]) { x.beginPath(); x.moveTo(p[0] + d, p[1]); x.quadraticCurveTo(p[2] + d, p[3], p[4] + d, p[5]); x.stroke(); } }, n = k === 'W' ? 2 : 3;
      for (const y of k === 'W' ? [.36, .64] : [.5]) st(k === 'W' ? 24 : 12, -N, y * N, 0, y * N, N, y * N); for (let i = 0; i < n; i++) { const X = i * N / n; for (const m of [0, 1]) { const Y = v => (m ? 1 - v : v) * N, o = m * N / n / 2; st(k === 'W' ? 27 : 17, X + o, Y(.02), X + o + 50, Y(.24), X + o + 170, Y(.44)); st(k === 'W' ? 16 : 11, X + o + 85, Y(.05), X + o + 105, Y(.18), X + o + 160, Y(.28)); if (k === 'W') st(12, X + o + 20, Y(.3), X + o + 60, Y(.42), X + o + 130, Y(.52)); } } });
    tread[k] = std({ map: tex(draw('#131315', '#020202', v => `rgba(${v * 60 | 0},${v * 58 | 0},${v * 56 | 0},.35)`), true, [1, 1]), bumpMap: tex(draw('#c0c0c0', '#101010', v => `rgba(${v * 255 | 0},${v * 255 | 0},${v * 255 | 0},.18)`), false, [1, 1]), bumpScale: wet ? 3.5 : .7, roughness: wet ? .58 : .84 }); if (k === 'M' || k === 'H') { tread[k] = tread.S; }
  }
  const coverT = tex(cv(256, 256, x => { x.fillStyle = '#08090a'; x.fillRect(0, 0, 256, 256); x.translate(128, 128); for (let i = 0; i < 20; i++) { x.save(); x.rotate((i >> 1) * P / 5 + (i % 2 ? .13 : -.13)); x.fillStyle = '#5a5d63'; x.fillRect(-3, -124, 6, 104); x.restore(); } x.fillStyle = '#8d9096'; x.beginPath(); x.arc(0, 0, 20, 0, 7); x.fill(); }));
  const discT = tex(cv(512, 512, x => { x.fillStyle = '#34353a'; x.fillRect(0, 0, 512, 512); x.translate(256, 256); for (let r = 130; r < 256; r += 3) { x.strokeStyle = `rgba(${r % 2 ? 255 : 0},${r % 2 ? 255 : 0},255,.05)`; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } x.fillStyle = '#060607'; for (let i = 0; i < 72; i++) for (const r of [160, 196, 232]) { const a = i * P / 36 + r; x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, 4.2, 0, 7); x.fill(); } }));
  const glowT = tex(cv(256, 256, x => { x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); x.translate(128, 128); const g = x.createRadialGradient(0, 0, 0, 0, 0, 126); [[0, '#000'], [.34, '#1c0500'], [.39, '#ff5210'], [.55, '#ff8a2a'], [.68, '#ff6414'], [.735, '#d83206'], [.76, '#3a0a00'], [.9, '#1a0400'], [1, '#000']].forEach(s => g.addColorStop(...s)); x.fillStyle = g; x.fillRect(-128, -128, 256, 256); x.fillStyle = 'rgba(60,10,0,.55)'; for (let i = 0; i < 48; i++) for (const r of [60, 74, 87]) { const a = i * P / 24 + r; x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, 1.6, 0, 7); x.fill(); } }));
  const blob = tex(cv(128, 256, x => { const d = x.createImageData(128, 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 128; i++) { const u = Math.abs(i - 63.5) / 64, v = Math.abs(j - 127.5) / 128; d.data[(j * 128 + i) * 4 + 3] = (1 - THREE.MathUtils.smoothstep(u, .45, 1)) * (1 - THREE.MathUtils.smoothstep(v, .62, 1)) * 215; } x.putImageData(d, 0, 0); }));
  return _m = { glowT, side, tread, blob: new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    carbon: aoPatch(new THREE.MeshPhysicalMaterial({ map: carbonT, roughness: .42, metalness: .2, clearcoat: .55, clearcoatRoughness: .2, side: 2 })), dark: aoPatch(std({ color: 0x050506, roughness: .85 })), metal: aoPatch(std({ color: 0xa8a49e, roughness: .28, metalness: 1 })),
    dark0: std({ color: 0x08080a, roughness: .7 }), wdark: std({ color: 0x0c0c0e, roughness: .75 }), rim: std({ color: 0x2c2e33, roughness: .32, metalness: .85 }), nut: std({ color: 0xc4202a, roughness: .3, metalness: .8 }), disc: std({ map: discT, roughness: .45, metalness: .5 }), cover: std({ map: coverT, roughness: .4, metalness: .6 }), belt: std({ color: 0x17181c, roughness: .9 }),
    visor: new THREE.MeshPhysicalMaterial({ color: 0x1a120a, roughness: .04, metalness: .9, clearcoat: 1, side: 2 }) };
}
