import { mod, clamp, lerp } from './track.js';
import { angd } from './simbase.js';
// 멀티플레이용 시뮬레이션: 다른 사람이 계산한 차(c.rm)를 받은 데이터로 움직이고, 내가 맡은 차를 보냄
// 각자 자기 차를, 방장이 AI를 계산함. c.hid 사람 번호, c.human 사람이 운전, c.rm 다른 컴퓨터가 계산
export const seeded = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const SZ = 76, CS = 'SMHIW', b8 = (v, k = 255) => clamp(Math.round(v * k), 0, 255), i16 = v => clamp(Math.round(v), -32767, 32767);
// 출발 순서: 사람은 모여서, 나머지는 AI
export function netEntry(list, ai, N, grid) { const hs = N.hs.map(h => { const c = list.find(a => a.code === h.drv); return c && { ...c, drv: c.code, code: h.name, name: h.name, hid: h.id, comp: h.comp, human: true }; }).filter(Boolean), used = new Set(hs.map(c => c.drv)), bots = ai.filter(c => !used.has(c.code)).slice(0, Math.min(N.ai, 22 - hs.length)).map(c => ({ ...c, drv: c.code })), g = clamp(grid - 1, 0, bots.length); return [...bots.slice(0, g), ...hs, ...bots.slice(g)]; }
export function addNet(X) {
  const { S, T, opt, wrapD, q0 } = X, N = opt.net; if (!N) return; let me = N.me, host = N.host;
  const own = c => (c.hid || host) === me;
  function roles(m, h, race) { // 방장이 바뀌면 AI 계산을 넘겨받음
    me = m; host = h; for (const c of S.cars) { const r = !own(c); if (c.hid && c.rm && race && !race.has(c.hid) && !c.gone) { if (!c.fin) c.out ||= S.t; c.gone = true; } if (r === !!c.rm) continue; c.rm = r; c.nt = null; c.nc = 0;
      if (r) { c.tac = c.err = null; c.lock = 0; continue; } c.v = Math.max(0, c.vx); c.latV = 0; c.hint = Math.floor(c.s / T.ds) % T.N; if (c.pit) { const p = c.pit; c.pit = { ...p, q0: q0(c.s) - 100, l0: c.lat, sw: p.done ? 1 : 0 }; c.pitReq = true; c.nextComp ||= 'M'; } else if (Math.abs(c.vy) > 1.4 || c.yo > .05 || c.flip) X.loosen(c); }
  }
  function pack(all) {
    const cs = S.cars.filter(c => !c.rm && !c.gone && (all || c.player)), d = new DataView(new ArrayBuffer(8 + cs.length * SZ)); d.setUint8(1, 1); d.setUint8(2, cs.length); d.setUint32(4, Math.max(0, Math.round(S.t * 1000))); let o = 8;
    for (const c of cs) {
      const vy = c.player || c.loose ? c.vy : c.latV || 0, q = c.sent, dt = q ? S.t - q.t : 0; let w = 0, a = 0; if (q && dt > .01 && dt < .5) { w = clamp(angd(c.th, q.th) / dt, -6, 6); a = clamp((c.vx - q.vx) / dt, -60, 30); } c.sent = { t: S.t, th: c.th, vx: c.vx }; const p = c.pit, ps = !p ? 0 : p.done ? 3 : p.t0 ? 2 : 1;
      d.setUint8(o, S.cars.indexOf(c)); d.setUint8(o + 1, (c.loose ? 1 : 0) | (c.lock ? 2 : 0) | (c.drs ? 4 : 0) | (c.fwOff ? 8 : 0) | (c.out ? 16 : 0) | (c.flip ? 32 : 0) | (c.boost ? 64 : 0) | (c.pitFix ? 128 : 0)); d.setUint8(o + 2, (c.surf || 0) & 7 | ps << 3 | CS.indexOf(c.comp) << 5); d.setUint8(o + 3, c.gear);
      d.setFloat32(o + 4, c.x); d.setFloat32(o + 8, c.z); d.setFloat32(o + 12, c.dist); d.setInt16(o + 16, i16(angd(c.th, 0) * 1e4)); d.setInt16(o + 18, i16(c.vx * 100)); d.setInt16(o + 20, i16(vy * 100)); d.setInt16(o + 22, i16(w * 1000)); d.setInt16(o + 24, i16(a * 100)); d.setInt16(o + 26, i16(c.yo * 1000)); d.setInt16(o + 28, i16(c.vyo * 100)); d.setInt16(o + 30, i16(c.rl * 1000)); d.setInt16(o + 32, i16(c.pi * 1000)); d.setInt16(o + 34, i16(c.steer * 1e4));
      [c.thr, c.brk, c.rpm, c.dmg, c.jack || 0, (c.wear[0] + c.wear[1] + c.wear[2] + c.wear[3]) / 4, c.bat, c.heat, c.slipA, Math.min(1, c.lk || 0), c.aero].forEach((v, i) => d.setUint8(o + 36 + i, b8(v || 0))); d.setUint8(o + 47, b8(c.fuel, 2)); d.setUint8(o + 48, c.lap); d.setUint8(o + 49, c.stops); d.setUint8(o + 50, p ? b8(p.dur || 0, 20) : 0); d.setUint8(o + 51, c.finL || 0); d.setFloat32(o + 52, c.last); d.setFloat32(o + 56, c.best); d.setFloat32(o + 60, c.fin); d.setFloat32(o + 64, p?.t0 || 0); d.setInt16(o + 68, i16((c.ay || 0) * 100)); d.setUint8(o + 70, c.pen || 0); o += SZ;
    } return d.buffer;
  }
  function recv(buf) {
    const d = new DataView(buf); if (d.byteLength < 8 || d.getUint8(1) !== 1) return; const from = d.getUint8(0), n = d.getUint8(2), t = d.getUint32(4) / 1000; if (d.byteLength !== 8 + n * SZ) return;
    for (let k = 0, o = 8; k < n; k++, o += SZ) {
      const c = S.cars[d.getUint8(o)]; if (!c || !c.rm || ((c.hid || host) & 255) !== from || c.gone || (c.nt && t <= c.nt.t)) continue; const F = d.getUint8(o + 1), G = d.getUint8(o + 2), f = i => d.getFloat32(o + i), h = i => d.getInt16(o + i), u = i => d.getUint8(o + i) / 255;
      const m = { t, x: f(4), z: f(8), dist: f(12), th: h(16) / 1e4, vx: h(18) / 100, vy: h(20) / 100, w: h(22) / 1000, a: h(24) / 100, yo: h(26) / 1000, vyo: h(28) / 100, rl: h(30) / 1000, pi: h(32) / 1000 }; if (![m.x, m.z, m.dist].every(Number.isFinite)) continue;
      c.loose = F & 1 ? Math.max(c.loose, .001) : 0; c.lock = F & 2 ? 1 : 0; c.drs = F & 4 ? 1 : 0; c.fwOff = !!(F & 8); if (F & 16 && !c.out) { c.out = S.t; S.events.push({ t: 'out', c }); } c.flip = F & 32 ? c.flip || S.t : 0; c.boost = F & 64 ? 1 : 0; c.pitFix = !!(F & 128); c.surf = G & 7; c.comp = CS[G >> 5] || 'M'; c.gear = d.getUint8(o + 3); c.steer = h(34) / 1e4;
      [c.thr, c.brk, c.rpm, c.dmg, c.jack, , c.bat, c.heat, c.slipA, c.lk, c.aero] = [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46].map(u); c.wear.fill(u(41)); c.fuel = d.getUint8(o + 47) / 2; c.lap = d.getUint8(o + 48); c.stops = d.getUint8(o + 49); c.last = f(52); const best = f(56); c.ay = h(68) / 100; c.ax = m.a; c.pen = d.getUint8(o + 70);
      if (best && best !== c.best) { c.best = best; if (!S.fastest || best < S.fastest.t) { S.fastest = { t: best, c }; if (c.lap > 1) S.events.push({ t: 'fast', c }); } } if (f(60) && !c.fin) { c.fin = f(60); c.finL = d.getUint8(o + 51); S.flag = true; }
      const ps = G >> 3 & 3; if (!ps) c.pit = null; else { c.pit ||= {}; c.pit.t0 = ps > 1 ? f(64) : 0; c.pit.dur = d.getUint8(o + 50) / 20; c.pit.done = ps === 3; }
      // 새 데이터가 오면 지금 보이는 위치와의 차이를 기억해 두고 천천히 없앰
      const p = pred(m); if (c.nt) { const ex = c.x - p.x, ez = c.z - p.z; c.ne = Math.hypot(ex, ez) > 14 ? { x: 0, z: 0, th: 0 } : { x: ex, z: ez, th: angd(c.th, p.th) }; } else c.ne = { x: 0, z: 0, th: 0 }; c.nt = m;
    }
  }
  // 받은 순간부터 지금까지 흐른 시간만큼 앞으로 옮긴 예상 위치 (지연 보정)
  function pred(m) { const age = Math.max(0, S.t - m.t), g = Math.min(age, .35), late = Math.min(Math.max(0, age - .35), .8), v1 = Math.max(Math.min(0, m.vx), m.vx + m.a * g), va = (m.vx + v1) / 2, th = m.th + m.w * g, tm = m.th + m.w * g / 2, tv = v1 * late * (1 - late / 1.6); return { x: m.x + (-Math.sin(tm) * va + Math.cos(tm) * m.vy) * g - Math.sin(th) * tv, z: m.z + (-Math.cos(tm) * va - Math.sin(tm) * m.vy) * g - Math.cos(th) * tv, th, v: v1 * (1 - late / .8), d: m.dist + va * g + tv, g, age }; }
  function netStep(c, dt) {
    const m = c.nt; if (!m) { c.v = c.vx = 0; return; } const p = pred(m), k = Math.exp(-dt * 7), e = c.ne; e.x *= k; e.z *= k; e.th *= k; c.x = p.x + e.x; c.z = p.z + e.z; c.th = p.th + e.th; c.vx = c.v = p.v; c.vy = m.vy; c.r = -m.w; c.nc = p.age > 1.2 ? 1 : 0; // 1.2초 넘게 소식이 없으면 부딪히지 않게 함
    c.yo = Math.max(0, m.yo + (m.yo > 0 || m.vyo > 0 ? m.vyo * p.g - 4.9 * p.g * p.g : 0)); c.rl = lerp(m.rl, c.rl, k); c.pi = lerp(m.pi, c.pi, k); if (c.loose) c.loose += dt;
    if (c.out && p.age > 3) { c.gone = true; return; }
    const l = T.locate(c.x, c.z, Math.floor(mod(p.d, T.L) / T.ds) % T.N, {}); c.hint = l.i; c.s = l.s; c.lat = l.lat; if (c.pit) c.pit.lat = l.lat; c.dist = p.d + clamp(wrapD(l.s - mod(p.d, T.L)), -30, 30);
    const cp = Math.floor(c.dist / 50); if (cp > (c.cp ?? -1)) { for (let i = (c.cp ?? cp - 1) + 1; i <= cp; i++) c.pass[Math.max(0, i)] = S.t; c.cp = cp; }
  }
  function skip(d) { S.t += d; const P = S.player; if (S.state === 'race' && !P.fin) P.lapT = Math.max(0, P.lapT + d); }
  S.net = { roles, pack, recv, skip }; X.netStep = netStep; for (const c of S.cars) c.rm = !own(c);
}
