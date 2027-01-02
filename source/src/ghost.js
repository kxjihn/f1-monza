import * as THREE from 'three';
import { CIRCUIT } from './track.js';
// 고스트 랩: 가장 빠른 랩의 위치를 저장했다가 반투명 차로 다시 달리게 함
export function makeGhost(scene, makeCar) {
  let car = null, rec = null, best = null, rival = null, done = null, key = '', idx = 0, live = false, S = null, fin = null, pd = 0, pt = 0; const seg = 25;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.);float near=smoothstep(2.5,7.,length(v));gl_FragColor=vec4(vec3(.08,.42,1.)*(.06+f*.75)*near,1.);}' });
  const make = team => { const m = makeCar(team, 0, { hi: false }); m.root.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.layers.set(0); o.renderOrder = 5; } if (o.isLight) o.visible = false; }); m.light(false); m.bl.visible = false; m.wheels.forEach(w => w.glow.visible = false); m.root.visible = false; scene.add(m.root); return m; };
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
  const weather = () => S.wet > .3 ? 'wet' : 'dry';
  const gkey = () => S.opt.ta ? `f1ghost_ta_${CIRCUIT.id}_${S.opt.assist}` : `f1ghost_${CIRCUIT.id === 'monza' ? 'monza3' : CIRCUIT.id + '1'}_${weather()}`; // 타임어택 기록은 주행 보조 등급별로 따로
  const ref = () => rival || best; // 따라 달릴 기록: 고른 상대가 있으면 그것, 없으면 내 최고 기록
  const G = {
    start(sim) { S = sim; key = gkey(); best = store.get(key); rec = fin = rival = done = null; live = false; if (car) car.root.visible = false; },
    has: () => !!ref(), time: () => ref()?.t || 0, own: () => best, last: () => done, chase(d) { rival = d; },
    ref: () => live ? ref() : null, current: () => rec, final: () => fin, // 코너 분석용: 기준 랩, 기록 중인 랩, 직전 랩의 최종 차이
    begin() { pd = pt = 0; rec = { w: weather(), p: [], b: [] }; idx = 0; const k = gkey(); if (k !== key) { key = k; best = store.get(k); } live = !!ref(); },
    lap(t, inv) { const r = rec; rec = null; fin = r && !inv && !r.bad && live && ref() ? { d: t - ref().t, lap: S.player.lap } : null; done = r && !inv && !r.bad && r.p.length >= 100 ? { t, p: r.p, b: r.b } : null; if (!r || inv || r.bad || r.p.length < 100 || r.w !== weather() || best && best.t <= t) return false; best = { t, p: r.p, b: r.b, v: 2 }; store.set(key, best); return true; },
    delta(P) { const best = ref(); if (!best || !live || P.pit || P.lapT < 1) return null; const d = P.dist - P.lap * S.T.L, k = Math.floor(d / seg), a = best.b[k], b = best.b[k + 1]; if (a == null || b == null) return null; return P.lapT - (a + (b - a) * (d / seg - k)); },
    update(sim, O, run, height) {
      const P = S.player, t = P.lapT, best = ref(); if (rec && run) { if (P.pit) rec.bad = 1; const p = rec.p, n = p.length; if (!n || t - p[n - 4] >= .05) p.push(+t.toFixed(3), +P.x.toFixed(2), +P.z.toFixed(2), +P.th.toFixed(3)); const d = P.dist - P.lap * S.T.L, k = Math.floor(d / seg); for (let i = rec.b.length; i <= k; i++) rec.b[i] = +(d > pd ? pt + (t - pt) * Math.min(1, Math.max(0, (i * seg - pd) / (d - pd))) : t).toFixed(4); pd = d; pt = t; /* 프레임 사이를 보간해 1ms 단위로 기록 */ }
      const on = run && O.ghost && live && best && S.opt.mode === 'free' && t < best.t; if (!on) { if (car) car.root.visible = false; return; } car ||= make(P.team); const p = best.p; if (idx * 4 >= p.length || p[idx * 4] > t) idx = 0; while ((idx + 2) * 4 < p.length && p[(idx + 1) * 4] <= t) idx++; const i = idx * 4; if (i + 7 >= p.length) return; const u = Math.min(1, Math.max(0, (t - p[i]) / (p[i + 4] - p[i]))), x = p[i + 1] + (p[i + 5] - p[i + 1]) * u, z = p[i + 2] + (p[i + 6] - p[i + 2]) * u; let d = p[i + 7] - p[i + 3]; d -= Math.round(d / 6.28318530718) * 6.28318530718; const th = p[i + 3] + d * u; car.root.visible = Math.hypot(x - P.x, z - P.z) < 700; car.root.position.set(x, height(x, z), z); const e = 1.7, hf = height(x - Math.sin(th) * e, z - Math.cos(th) * e), hr = height(x + Math.sin(th) * e, z + Math.cos(th) * e); car.root.rotation.set(Math.atan2(hf - hr, 2 * e), th, 0, 'YXZ');
    }
  };
  return G;
}
