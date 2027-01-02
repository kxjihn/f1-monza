import { mod, clamp, lerp, smooth, height, PIT } from './track.js';
import { G, L, A, B, HCG, RHO, COMP, WETMU, muOf, DRS, TWIN, tgrip, PITV, PI, angd, wearGrip, GEAR, icePower } from './simbase.js';
// 피트 진입, 정차, 출차
export function addPit(X) {
  const { S, T, opt, rnd, prof, base, wrapD, q0, adv } = X;
  const IN = PIT.in, LI = PIT.limIn;
  S.boxS = c => PIT.box0 + c.ti * PIT.step;
  function pitStep(c, dt) {
    const p = c.pit, q = q0(c.s), bs = S.boxS(c); let vt;
    if (q < LI) vt = Math.min(Math.sqrt(PITV * PITV + 2 * 26 * Math.max(0, LI - q)), 75); else if (q < Math.max(PIT.limOut - 110, PIT.box0 + 10 * PIT.step + 20)) vt = PITV; else vt = Math.min(95, T.at(prof, c.s) * .9, T.at(prof, c.s + 40) * .92); // 출구 바로 뒤가 코너면 속도를 줄여서 내보냄
    if (!p.done) { const d = bs - q; if (d < 80 && d > -3) vt = Math.min(vt, Math.sqrt(2 * 17 * Math.max(0, d - .02)) + .12); if (d < .06 && !p.t0) { p.t0 = S.t; c.pitFix = c.dmg > .12 || c.fwOff; p.dur = 2 + rnd() * .5 + (c.dmg > .12 || c.fwOff ? 2.8 : 0) + (rnd() < .05 ? 1.2 : 0); if (S.cars.some(o => o !== c && o.ti === c.ti && o.pit?.t0 && !o.pit.done)) p.dur += 3; if (c.player) S.events.push({ t: 'box' }); } if (p.t0) { vt = 0; c.v = 0; { const u = (S.t - p.t0) / p.dur; c.jack = smooth(.05, .15, u) * (1 - smooth(.86, .93, u)); } if (S.t - p.t0 > p.dur * .5 && !p.sw) { p.sw = 1; c.comp = c.nextComp || c.comp; c.used.push(c.comp); c.wear = [0, 0, 0, 0]; c.dmg = 0; c.fwOff = false; c.flat = 0; c.spinT = 0; c.temp = .3; c.tt = c.tt.map(() => TWIN[c.comp][0] - 8); c.newTyre = 1; } if (S.t - p.t0 > p.dur) { p.done = true; c.stops++; c.jack = 0; S.events.push({ t: 'stop', c, v: p.dur }); } } }
    else if (S.cars.some(o => o !== c && o.pit && !(o.pit.t0 && !o.pit.done) && q < bs + 14 && ((d) => d < 6 && d > -34)(q0(o.s) - q) && o.v > 5) && c.v < 6) vt = 0;
    for (const o of S.cars) if (o !== c && o.pit && !(o.pit.t0 && !o.pit.done)) { const d = q0(o.s) - q; if (d > 0 && d < 14 && Math.abs(o.lat - c.lat) < 2) vt = Math.min(vt, o.v + (d - 7) * 1.2); }
    const a = c.v < vt ? Math.min((vt - c.v) * 5, 720e3 * .8 / Math.max(c.v, 11) / 850 * lerp(1, .7, S.wet)) : Math.max((vt - c.v) * 8, -40); c.v = Math.max(0, c.v + a * dt); c.ax = a; c.thr = clamp(a / 8, 0, 1); c.brk = clamp(-a / 25, 0, 1);
    const bay = smooth(bs - 24, bs - 7, q) * (1 - smooth(bs + 4, bs + 18, q)), wide = lerp(T.pitLat(c.s), PIT.box + 1.2, bay), nl = lerp(p.l0, wide, smooth(0, 70, q - p.q0)), o = c.lat; p.lat = nl; c.lat = nl; c.latV = (nl - o) / dt; adv(c, dt, T.at(T.k, c.s)); c.steer = clamp(c.latV * .03, -.2, .2); let g = 1; while (g < 8 && c.v > GEAR[g] * .98) g++; c.gear = g; c.rpm = p.t0 && !p.done ? .4 : clamp(c.v / GEAR[g], .3, 1);
    if (q > PIT.out && q < PIT.out + 300) { c.pit = null; c.pitReq = false; c.hint = Math.floor(c.s / T.ds) % T.N; c.vx = c.v; c.vy = c.r = 0; c.nextComp = null; c.side = 0; if (c.player) S.events.push({ t: 'pitout' }); }
  }
  Object.assign(X, { pitStep, pitIn: IN });
}
