import { mod, clamp, lerp, smooth, PIT, START_S, CIRCUIT, speedProfile } from './track.js';
import { TEAMS } from './teams.js';
import { G, L, RHO, WETMU, muOf, wearGrip } from './simbase.js';
import { addPhysics } from './physics.js';
import { addCrash } from './crash.js';
import { addAI } from './ai.js';
import { addPit } from './pit.js';
import { makeStewards } from './stewards.js';
import { makeLimits } from './limits.js';
import { addNet, netEntry, seeded } from './netsim.js';
export * from './simbase.js';
// 경기 진행: 참가 차량, 날씨, 랩과 순위. 차량별 계산은 physics, ai, crash, pit 모듈이 맡음
export function makeSim(T, opt) {
  const S = { T, opt, t: 0, state: 'grid', cars: [], lights: 0, order: [], events: [], pitLoss: 10, fastest: null, laps: opt.laps, wearMul: opt.ta ? 0 : opt.wear !== 'scaled' ? 1 : opt.mode === 'free' ? 3 : CIRCUIT.laps / Math.max(5, opt.laps) };
  S.mustStop = opt.mode === 'race' && !opt.wet && opt.laps >= 5;
  const base = opt.wet ? WETMU.I : 1.88, prof = speedProfile(T, base * .985); S.prof = prof; S.base = base; S.wet = S.rain = opt.wet ? 1 : 0; S.everWet = !!opt.wet; S.debris = [];
  S.pf = () => Math.sqrt(Math.max(muOf('I', S.wet), muOf('M', S.wet)) / base);
  const rnd = opt.net ? seeded(opt.net.seed) : Math.random; if (opt.net?.plan) { S.plan = opt.net.plan.map(p => ({ ...p })); S.target = 0; } else if (opt.weather === 'var') { const len = opt.mode === 'race' ? opt.laps * 88 : 420; S.plan = [{ t: len * (.22 + rnd() * .3), r: .55 + rnd() * .45 }]; if (rnd() < .6) S.plan.push({ t: S.plan[0].t + len * (.25 + rnd() * .2), r: 0 }); S.target = 0; }
  // ---------- 참가 차량 ----------
  const list = []; TEAMS.forEach((t, ti) => t.dr.forEach((d, di) => list.push({ team: t, ti, di, code: d[0], name: d[1], num: d[2], sk: t.sk - di * .0015 })));
  const pl = list.find(c => c.code === opt.driver) || list[0]; const ai = opt.mode === 'race' ? list.filter(c => c !== pl).map(c => ({ c, q: c.sk + (rnd() - .5) * .012 })).sort((a, b) => b.q - a.q).map(a => a.c) : [];
  const gp = clamp(opt.grid - 1, 0, ai.length), entry = opt.net ? netEntry(list, ai.concat(pl).sort((a, b) => b.sk - a.sk || a.ti - b.ti), opt.net, opt.grid) : [...ai]; if (!opt.net) entry.splice(gp, 0, pl);
  const diff = { easy: .875, normal: .925, hard: .978 }[opt.diff] || .955;
  entry.forEach((c, i) => {
    const s = START_S - 4.2 - i * 8, lat = i % 2 ? 3 : -3, wetC = opt.wet ? 'I' : null, qq = 0;
    const car = { ...c, i, player: opt.net ? c.hid === opt.net.me : c === pl, human: !!c.hid || c === pl, s, dist: s, lat, v: 0, x: 0, y: 0, z: 0, th: 0, vx: 0, vy: 0, r: 0, steer: 0, thr: 0, brk: 0, gear: 1, rpm: .3, wear: [0, 0, 0, 0], temp: .6, comp: c.comp || wetC || (c === pl ? opt.comp : rnd() < .55 ? 'M' : rnd() < .6 ? 'H' : 'S'), fuel: Math.max(3, opt.laps * 1.62 + 3), bat: 1, dmg: 0, lap: 0, lapT: 0, last: 0, best: 0, bestS: [0, 0, 0], sec: 0, secT: [], pass: [], pit: null, pitReq: false, nextComp: null, stops: 0, fin: 0, spin: 0, flat: 0, spinT: 0, yo: 0, vyo: 0, rl: 0, pi: 0, wr: 0, wp: 0, loose: 0, flip: 0, drs: 0, drsOk: [0, 0], drsIn: -1, err: null, fwOff: false, heat: .2, spark: 0, hint: -1, ax: 0, ay: 0, aero: 0, slipL: 0, slipA: 0, latO: 0, latV: 0, pace: diff * (c.sk + (rnd() - .5) * .008), react: .12 + rnd() * .22, gap: 0, int: 0, pos: i + 1, surf: 0, used: [], roll: 0, pitch: 0, tt: [70, 70, 70, 70], tstate: 0, lk: 0, si: 0 };
    car.used.push(car.comp); car.pitAt = .62 + rnd() * .14; place(car); S.cars.push(car);
  });
  const P = S.player = S.cars.find(c => c.player);
  function place(c) { const p = T.pos(c.s, c.lat, {}); c.x = p.x; c.z = p.z; c.y = p.y; c.th = Math.atan2(-T.at(T.tx, c.s), -T.at(T.tz, c.s)); c.hint = Math.floor(c.s / T.ds) % T.N; }
  if (opt.mode === 'free') { const f0 = T.L - 493; P.s = P.dist = f0; P.lat = T.at(T.race, f0); place(P); P.vx = P.v = 60; P.lap = 0; S.state = 'race'; P.gear = 5; }
  const wrapD = d => mod(d + T.L / 2, T.L) - T.L / 2;
  function adv(c, dt, k) { const f = clamp(1 - k * c.lat, .45, 1.6), ds = c.v * dt / f; c.dist += ds; c.s = mod(c.dist, T.L); const p = T.pos(c.s, c.lat, {}); c.x = p.x; c.z = p.z; const p2 = T.pos(c.s + 1.2, c.lat, {}), p1 = T.pos(c.s - 1.2, c.lat, {}), dl = c.v > 3 ? clamp(c.latV / c.v, -.2, .2) : 0, th = Math.atan2(-(p2.x - p1.x), -(p2.z - p1.z)) - dl, d = mod(th - c.th + Math.PI, 2 * Math.PI) - Math.PI; c.th += d * Math.min(1, dt * 16); }
  const q0 = s => s > T.L / 2 ? s - T.L : s;
  const X = { S, T, opt, rnd, prof, base, wrapD, q0, adv }; addCrash(X); addPhysics(X); addAI(X); addPit(X); addNet(X); const { physics, aiStep, guard, drsStep, settle, free, looseStep, contacts, pitStep, pitIn: IN } = X;
  const stewards = opt.mode === 'race' && !opt.net ? makeStewards(S, T, wrapD) : null; // 방 경기는 기기마다 판정이 달라질 수 있어 끔
  const limits = makeLimits(S, T, wrapD, opt.mode === 'race');
  // ---------- 진행 ----------
  S.bestSec = [0, 0, 0]; const secDone = (c, i, t) => { c.bs = c.bs || [0, 0, 0]; c.lastS = c.lastS || []; if (c.lap === 0 && opt.mode === 'race' && i === 0 || t < 15) return; const ov = !S.bestSec[i] || t < S.bestSec[i], pb = !c.bs[i] || t < c.bs[i]; if (ov) S.bestSec[i] = t; if (pb) c.bs[i] = t; c.lastS[i] = { t, k: ov ? 2 : pb ? 1 : 0 }; };
  S.toggleDRS = () => { if (P.drsCan) P.drs = P.drs ? 0 : 1; return P.drsCan; };
  function weather(dt) { if (!S.plan) return; const n = S.plan[0]; if (n && S.t - (S.t0 || S.t) > n.t) { S.target = n.r; S.plan.shift(); S.events.push({ t: 'rain', on: n.r > 0 }); } if (n && !n.warn && S.t - (S.t0 || S.t) > n.t - 40) { n.warn = 1; S.events.push({ t: 'fore', on: n.r > 0 }); } S.rain += clamp((S.target || 0) - S.rain, -dt / 14, dt / 18); S.wet = clamp(S.wet + (S.rain > .1 ? S.rain * dt / 38 : -dt / 75), 0, 1); if (S.wet > .3) S.everWet = true; }
  function progress(c, s0) {
    if (c.player || c.loose) { const d = wrapD(c.s - mod(c.dist, T.L)); c.dist += d; }
    c.lapT += S.dt; const cp = Math.floor(c.dist / 50); if (cp > (c.cp ?? -1)) { for (let i = Math.max(0, (c.cp ?? cp - 1) + 1); i <= cp; i++) c.pass[i] = S.t; c.cp = cp; }
    const sec = c.s < T.L * .34 ? 0 : c.s < T.L * .69 ? 1 : 2; if (sec === (c.sec + 1) % 3 && !(sec === 0 && c.dist < 100 + c.lap * T.L)) { c.secT[c.sec] = c.lapT - (c.sec ? c.secT.slice(0, c.sec).reduce((a, b) => a + b, 0) : 0); c.bs = c.bs || [0, 0, 0]; c.lastS = c.lastS || []; const st = c.secT[c.sec]; secDone(c, c.sec, st); c.sec = sec; }
    const lap = Math.floor(c.dist / T.L); if (lap > c.lap) {
      // 타임어택: 1/120초 단위가 아니라 선을 넘은 순간까지 계산해 기록
      const over = opt.ta && c.player ? clamp((c.dist - lap * T.L) / Math.max(1, c.vx), 0, S.dt) : 0; c.lapT -= over;
      secDone(c, 2, c.lapT - (c.secT[0] || 0) - (c.secT[1] || 0)); const full = (c.lap > 0 || opt.mode === 'free' && c.started), inv = c.player && c.inv; if (full && c.player) S.events.push({ t: 'lapdone', time: c.lapT, inv }); if (c.player) c.inv = false; if (full && inv) c.last = c.lapT; else if (full) { c.last = c.lapT; if (!c.best || c.last < c.best) c.best = c.last; if (!S.fastest || c.last < S.fastest.t) { S.fastest = { t: c.last, c }; if (c.lap > 0) S.events.push({ t: 'fast', c }); } } c.started = true; c.lap = lap; c.lapT = over; if (opt.ta && c.player) { c.bat = 1; } c.sec = 0; c.secT = []; if (c.player) S.events.push({ t: 'lap', last: full ? c.last : 0, inv });
      if (opt.mode === 'race' && !c.fin && (c.lap >= S.laps || S.flag)) { c.fin = S.t; if (S.mustStop && !S.everWet && new Set(c.used).size < 2) { c.fin += 30; c.pen = 30; } c.fin += c.tpen || 0; c.finL = c.lap; S.flag = true; if (c.player) { S.state = 'done'; S.events.push({ t: 'finish' }); } }
    }
  }
  S.step = (dt, inp) => {
    S.dt = dt; S.t += dt;
    if (S.state === 'grid') { return; }
    if (S.state === 'lights') { const e = S.t - S.tL; S.lights = Math.min(5, Math.floor(e)); if (e > 5 + S.hold) { S.state = 'race'; S.lights = 0; S.t0 = S.t; S.events.push({ t: 'go' }); } P.rpm += ((inp.thr > .1 ? .82 : .3) - P.rpm) * dt * 6; P.thr = inp.thr; return; }
    S.t0 ??= S.t;
    weather(dt);
    if (opt.ta) P.fuel = 6; // 타임어택은 매 랩 같은 무게
    const limSeen = S.events.length;
    for (const c of S.cars) {
      if (c.gone) continue; if (c.rm) { X.netStep(c, dt); continue; } if (c.out) { if (S.t - c.out > 14 && Math.hypot(c.x - P.x, c.z - P.z) > 90) c.gone = true; else free(c, dt, 9); continue; } drsStep(c);
      const s0 = c.s, q = q0(c.s); if (c.pitReq && !c.pit && !c.loose && !c.fin && q > IN && q < IN + 90 && c.lap + 1 < S.laps + (opt.mode === 'free' ? 1e9 : 0)) { c.pit = { q0: q, l0: c.lat, lat: c.lat }; c.v = c.player ? c.vx : c.v; if (c.player) S.events.push({ t: 'pitin' }); }
      if (c.fin && !c.player) { c.v = Math.max(0, c.v); }
      if (c.pit) pitStep(c, dt); else if (c.player && !S.auto) { const n = 2; for (let i = 0; i < n; i++) physics(c, inp, dt / n); } else if (c.player) { const n = 2; S.auto(inp); for (let i = 0; i < n; i++) physics(c, inp, dt / n); } else if (c.loose) looseStep(c, dt); else { const v0 = c.v; settle(c, dt); aiStep(c, dt); guard(c, dt, v0); if (c.flat) c.v = Math.min(c.v, Math.max(50, v0 - 16 * dt)); }
      progress(c, s0); if ((!c.player && !c.loose) || c.pit) c.vx = c.v;
    }
    const seenEv = S.events.length; contacts(); stewards?.step(dt, seenEv); if (!S.player.out) limits(S.player, dt, limSeen);
    S.order = [...S.cars].sort((a, b) => (a.fin && b.fin) ? b.finL - a.finL || a.fin - b.fin : (a.out ? 1 : 0) - (b.out ? 1 : 0) || b.dist - a.dist); const ld = S.order[0]; S.order.forEach((c, i) => { const op = c.pos; c.pos = i + 1; if (c.gone && !c.fin) c.gap = 999; if (c.player && op !== c.pos && S.t - S.t0 > 3) S.events.push({ t: 'pos', d: op - c.pos }); if (i) { const a = S.order[i - 1]; const dd = a.dist - c.dist; c.int = c.fin && a.fin ? Math.max(0, c.fin - a.fin) : dd < 400 || !a.pass[c.cp] ? Math.max(0, dd) / Math.max(18, c.v) : c.pass[c.cp] - a.pass[c.cp]; c.gap = a.gap + c.int; } else c.gap = c.int = 0; });
  };
  S.startLights = () => { S.state = 'lights'; S.tL = S.t; S.hold = .4 + rnd() * 1.8; };
  S.reset = c => { if (opt.ta && c.player) c.inv = true; c.s = mod(c.dist, T.L); c.lat = T.at(T.race, c.s); place(c); c.yo = c.vyo = c.rl = c.pi = c.wr = c.wp = c.flip = 0; c.vx = c.v = 12; c.vy = c.r = c.steer = 0; c.gear = 1; };
  // 자동 주행 (검증용, 완주 후 쿨다운 랩)
  S.driver = (skill = 1) => inp => { const c = P, v = Math.max(8, c.vx), la = 5 + v * .24, p = T.pos(c.s + la, T.at(T.race, c.s + la), {}), dx = p.x - c.x, dz = p.z - c.z, f = -Math.sin(c.th) * dx - Math.cos(c.th) * dz, r = Math.cos(c.th) * dx - Math.sin(c.th) * dz, d = Math.atan(2 * L * r / (f * f + r * r)), cl = 3.7, m = 800 + c.fuel, km = muOf(c.comp, S.wet) * (G + RHO * cl * v * v / m) / Math.max(30, v * v), dm = clamp(Math.min(L * km * .98, .33) + lerp(.082, .075, S.wet), .02, .36); inp.steer = clamp((d * (1 + v * .006)) / dm, -1, 1); const g = Math.sqrt(wearGrip((c.wear[0] + c.wear[2]) / 2, c.comp) * muOf(c.comp, S.wet) / base), vt = T.at(prof, c.s + v * .1) * skill * g; inp.thr = v < vt - .3 ? clamp((vt - v) * .5, .15, 1) : 0; inp.brk = v > vt + .4 ? clamp((v - vt) * .35, 0, 1) : 0; inp.analog = true; inp.rev = false; };
  return S;
}
