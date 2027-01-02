// F1 차량: 형상(cargeo.js) + 도장/재질(cartex.js)을 조립. 앞 = -Z, 바닥 y = 0
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildCarGeo, LEVELS, FPIV, RPIV, WR, AX, V, arm, grid } from './cargeo.js';
import { getMats, livery, detailTex, dropTex, helmetTex, screenTex, aoPatch } from './cartex.js';
import AO from './carao.js';
export { TYRES } from './cartyres.js'; export { livery, WR, AX };
const G = []; // 단계별 형상 캐시
function geo(i) {
  if (G[i]) return G[i]; const g = buildCarGeo(LEVELS[i]), put = (o, k) => { const s = atob(AO[i][k] || ''), n = o.attributes.position.count, a = new Uint8Array(n); if (s.length === n) for (let j = 0; j < n; j++) a[j] = s.charCodeAt(j); else { a.fill(255); console.warn('차량 AO를 다시 구워야 해요:', i, k); } o.setAttribute('ao', new THREE.BufferAttribute(a, 1, true)); };
  for (const k in g.body) put(g.body[k], k); put(g.ff, 'ff'); put(g.rf, 'rf'); return G[i] = g;
}
const FAR = { hi: [[0, 0], [1, 32]], lo: [[1, 0], [2, 30]] }; // [형상 단계, 시작 거리 m]
function lod(kind, f) { const L = new THREE.LOD(); for (const [i, d] of FAR[kind]) L.addLevel(f(geo(i), i), d, .08); return L; }
const mesh = (g, m, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; return o; };
const group = (...a) => { const g = new THREE.Group(); a.forEach(o => o && g.add(o)); return g; };
const mg = a => mergeGeometries(a.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; }));
// 바퀴 하나. sds/tds = 타이어 종류에 따라 재질이 바뀌는 메시들
function wheelLOD(front, kind) {
  const M = getMats(), sds = [], tds = [], L = lod(kind, (G, i) => { const g = G[front ? 'wf' : 'wr'], sd = mesh(g.side, M.side.M, false), td = mesh(g.tread, M.tread.M); sds.push(sd); tds.push(td); const o = group(td, sd, mesh(g.dark, M.wdark, false), mesh(g.rim, M.rim, false), i < 2 && mesh(g.disc, M.disc, false), g.metal && mesh(g.metal, M.nut, false)); if (i === 2) { const c = mesh(coverG, M.cover, false); c.position.x = g.hw - .078; o.add(c); } return o; });
  return { L, sds, tds, comp(k) { sds.forEach(m => m.material = M.side[k]); tds.forEach(m => m.material = M.tread[k]); } };
}
const coverG = new THREE.CircleGeometry(.226, 28).rotateY(Math.PI / 2), glowG = new THREE.CircleGeometry(.222, 40).rotateY(Math.PI / 2);
export function makeWheel(front, comp, hi = true) { const w = wheelLOD(front, hi ? 'hi' : 'lo'), o = new THREE.Group(); o.add(w.L); w.comp(comp); o.comp = w.comp; o.traverse(m => m.layers.enable(1)); return o; }
// ---- 운전자, 운전대 ---------------------------------------------
let DG; function driverGeo() {
  if (DG) return DG; const { sin, cos, PI, max } = Math;
  // 헬멧: 턱이 앞으로 나온 달걀형. u = 둘레(0 = 뒤), v = 위에서 아래
  const hP = (u, v, k = 1) => { const a = u * PI * 2, p = v * PI * .86, s = sin(p), f = max(0, -cos(a)); let y = cos(p) * .138, r = s * .128; const z = cos(a) * r * 1.1, chin = f * f * max(0, -y + .01) * .55; return V(sin(a) * r * .93 * k, y * (k * .5 + .5) + .004, (z - chin) * k); };
  const shell = grid((u, v) => hP(u, v), 40, 26); { const uv = [], n = shell.attributes.position.count; for (let i = 0; i < n; i++) uv.push(Math.floor(i / 27) / 40, 1 - (i % 27) / 26); shell.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
  const visor = grid((u, v) => hP(.255 + .49 * u, .425 + .19 * v - .0 * u, 1.022), 26, 8), gasket = mg([grid((u, v) => hP(.245 + .51 * u, .41 + .222 * v, 1.012), 26, 8), new THREE.SphereGeometry(.05, 10, 6).scale(1, .5, 1).translate(0, -.12, .02)]);
  const trim = mg([...[-1, 1].map(s => new THREE.CylinderGeometry(.013, .013, .012, 12).rotateZ(PI / 2).translate(s * .122, -.012, -.02)), new THREE.BoxGeometry(.09, .006, .05).rotateX(.25).translate(0, .11, .1), ...[-1, 1].map(s => new THREE.BoxGeometry(.018, .008, .03).translate(s * .035, .137, -.03))]);
  const suit = mg([new THREE.SphereGeometry(1, 24, 14).scale(.205, .15, .15).translate(0, .53, .27), ...[-1, 1].map(s => new THREE.SphereGeometry(1, 14, 10).scale(.075, .08, .085).translate(s * .155, .575, .21)), arm(V(0, .6, .22), V(0, .69, .2), .06, .06, 14)]);
  const belt = mg([...[-1, 1].map(s => grid((u, v) => V(s * (.05 + .045 * v + .02 * u), .688 - .23 * u * u - .02 * u, .27 - .24 * sin(u * 1.5)), 10, 2)), new THREE.TorusGeometry(.105, .022, 8, 20, PI).rotateX(PI / 2).scale(1, 1.4, 1).translate(0, .66, .2)]);
  return DG = { shell, visor, gasket, trim, suit, belt };
}
function wheelGroup(M, suitM) { // 운전대. userData.w가 회전하는 부분
  const sw = new THREE.Group(), wi = new THREE.Group(); sw.position.set(0, .665, -.23); sw.rotation.x = -.35; sw.add(wi); sw.userData.w = wi; const S2 = [1, -1];
  const sh = new THREE.Shape(); [[-.1, .062], [.1, .062], [.125, .035], [.118, -.02], [.085, -.075], [-.085, -.075], [-.118, -.02], [-.125, .035]].forEach((p, i) => i ? sh.lineTo(...p) : sh.moveTo(...p)); const pl = mg([new THREE.ExtrudeGeometry(sh, { depth: .014, bevelSize: .004, bevelThickness: .004, bevelSegments: 2 }).translate(0, 0, -.012)]);
  const cm = new THREE.MeshStandardMaterial({ color: 0x131417, roughness: .5, metalness: .2 }), glove = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: .85 }); wi.add(mesh(pl, cm, false));
  wi.add(mesh(mg(S2.flatMap(s => [new THREE.CapsuleGeometry(.0165, .1, 5, 10).rotateZ(s * .16).translate(s * .13, -.006, .004), new THREE.BoxGeometry(.05, .045, .004).translate(s * .09, .012, -.022)])), M.dark0, false));
  const g = []; for (const s of S2) { g.push(new THREE.SphereGeometry(1, 14, 10).scale(.031, .046, .034).translate(s * .137, -.004, .022)); for (let i = 0; i < 4; i++) g.push(new THREE.CapsuleGeometry(.0088, .026, 3, 7).rotateX(PI2).rotateY(s * -.5).translate(s * (.147 - .002 * i), .026 - i * .018, -.012)); g.push(new THREE.CapsuleGeometry(.0095, .028, 3, 7).rotateZ(s * 1.0).translate(s * .112, .022, .02)); } wi.add(mesh(mg(g), glove, false));
  wi.add(mesh(mg(S2.map(s => arm(V(s * .143, -.02, .045), V(s * .215, -.13, .3), .036, .036, 12))), suitM, false));
  const sc = mesh(new THREE.PlaneGeometry(.108, .062), new THREE.MeshBasicMaterial({ map: screenTex() }), false); sc.position.set(0, .012, .0068); wi.add(sc); sw.userData.scr = sc.material;
  const cg = [], cc = []; const col = ['#ff3030', '#ffd21f', '#35c94a', '#2f7bff', '#ff7a00', '#f2f2f2', '#c04bff', '#19c8c8']; const put = (geo, c) => { const n = geo.toNonIndexed(), k = new THREE.Color(c), a = []; for (let i = 0; i < n.attributes.position.count; i++) a.push(k.r, k.g, k.b); for (const q of Object.keys(n.attributes)) if (q !== 'position' && q !== 'normal') n.deleteAttribute(q); n.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); cg.push(n); };
  for (let i = 0; i < 8; i++) put(new THREE.CylinderGeometry(.0062, .007, .007, 12).rotateX(PI2).translate((i % 2 ? 1 : -1) * (.072 + (i >> 1) % 2 * .02), .046 - (i >> 1) * .021, .007), col[i]); for (let i = 0; i < 3; i++) put(new THREE.CylinderGeometry(.0105, .012, .012, 14).rotateX(PI2).translate((i - 1) * .046, -.05, .009), ['#d8232f', '#e9e9e9', '#2f7bff'][i]); for (let i = 0; i < 12; i++) put(new THREE.BoxGeometry(.006, .005, .004).translate((i - 5.5) * .0105, .053, .007), i < 4 ? '#22ff55' : i < 8 ? '#ff2222' : '#3a62ff');
  wi.add(mesh(mergeGeometries(cg), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, emissive: 0xffffff, emissiveIntensity: .02 }), false)); return sw;
}
const PI2 = Math.PI / 2; let ledG;
const mats = new Map();
export function makeCar(team, num, { hi = true, helmet = '#ffe600' } = {}) {
  const M = getMats(), kind = hi ? 'hi' : 'lo', root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const key = team.id + num + kind; let pm = mats.get(key);
  if (!pm) { const d = detailTex(); pm = aoPatch(new THREE.MeshPhysicalMaterial({ map: livery(team, num, hi ? 2048 : 1024), roughnessMap: d, bumpMap: d, bumpScale: hi ? 1.2 : 0, roughness: .5, metalness: .12, clearcoat: 1, clearcoatRoughness: .045, clearcoatNormalMap: dropTex(), clearcoatNormalScale: new THREE.Vector2(0, 0), side: 2 })); mats.set(key, pm); }
  body.add(lod(kind, g => group(mesh(g.body.paint, pm), mesh(g.body.carbon, M.carbon), mesh(g.body.dark, M.dark, false), mesh(g.body.metal, M.metal, false))));
  // 앞날개는 통째로 떨어질 수 있게 fwG에 모음
  const fwG = new THREE.Group(); body.add(fwG); fwG.add(lod(kind, g => group(mesh(g.body.fwP, pm), mesh(g.body.fwC, M.carbon))));
  const ff = new THREE.Group(); ff.position.copy(FPIV); ff.add(lod(kind, g => mesh(g.ff, pm))); fwG.add(ff); const rf = new THREE.Group(); rf.position.copy(RPIV); rf.add(lod(kind, g => mesh(g.rf, pm))); body.add(rf);
  // 운전자
  const D = driverGeo(), suitM = new THREE.MeshStandardMaterial({ color: new THREE.Color(team.c1).multiplyScalar(.7), roughness: .85 }), he = new THREE.Group(); he.add(mesh(D.shell, new THREE.MeshPhysicalMaterial({ map: helmetTex(helmet, team, num), roughness: .3, clearcoat: 1, clearcoatRoughness: .05, side: 2 })), mesh(D.gasket, M.dark0, false)); if (hi) he.add(mesh(D.trim, M.dark0, false)); he.position.set(0, .775, .19); body.add(he);
  const vz = mesh(D.visor, M.visor, false); vz.position.copy(he.position); body.add(vz, mesh(D.suit, suitM, false)); if (hi) body.add(mesh(D.belt, M.belt, false));
  let sw = null; if (hi) { sw = wheelGroup(M, suitM); body.add(sw); }
  // 후방 라이트와 엔드플레이트 라이트
  const lm = new THREE.MeshBasicMaterial({ color: 0x300000 }); if (!ledG) { const a = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) a.push(new THREE.BoxGeometry(.026, .018, .008).translate((i - 1) * .031, .323 + (j - 1.5) * .0235, 2.437)); for (const s of [1, -1]) a.push(new THREE.BoxGeometry(.01, .19, .008).translate(s * .498, .66, 2.478)); ledG = mg(a); } body.add(mesh(ledG, lm, false));
  // 바퀴
  const wheels = [];
  for (const [x, z] of [[-.8, -AX], [.8, -AX], [-.7575, AX], [.7575, AX]]) {
    const st = new THREE.Group(), sp = new THREE.Group(), mir = new THREE.Group(), s = Math.sign(x), front = z < 0, W = wheelLOD(front, kind); st.position.set(x, WR, z); if (s < 0) mir.rotation.y = Math.PI; st.add(mir); mir.add(sp); root.add(st); sp.add(W.L);
    const glow = new THREE.Mesh(glowG, new THREE.MeshBasicMaterial({ map: M.glowT, color: new THREE.Color(2.6, 1.5, 1.1), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.x = (front ? .29 : .385) / 2 - .0735; mir.add(glow);
    wheels.push({ st, sp, sd: W.sds[0], glow, s, W });
  }
  const bl = new THREE.Mesh(blobG, M.blob); bl.position.y = .012; bl.renderOrder = 2; root.add(bl);
  root.traverse(o => { if (o !== bl) o.layers.enable(1); });
  const small = [he, vz, ...body.children.filter(o => o.material === suitM)];
  const api = { root, body, wheels, sw, bl, fwG, ff, rf, he, vz, lm, pm,
    tyre(k) { wheels.forEach(w => w.W.comp(k)); api.wet(k === 'I' || k === 'W'); },
    wet(on) { pm.clearcoatNormalScale.setScalar(on ? .42 : 0); pm.clearcoatRoughness = on ? .09 : .045; }, // 차체 물방울
    dash(gear, kmh, bat) { if (sw) screenTex().draw(gear, kmh, bat); }, // 운전대 화면
    light(on) { lm.color.setRGB(on ? 14 : .25, on ? .35 : 0, on ? .2 : 0); },
    aero(t) { rf.rotation.x = .5 * t; ff.rotation.x = .16 * t; },
    heat(t) { for (const w of wheels) { w.glow.material.opacity = t; w.glow.visible = t > .005; } }, // 안 보이는 브레이크 불빛은 그리지 않음
    detail(on) { for (const p of small) p.visible = on; } };
  api.tyre('M'); return api;
}
const blobG = new THREE.PlaneGeometry(2.7, 6.4).rotateX(-Math.PI / 2);
