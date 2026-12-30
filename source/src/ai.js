import { mod, clamp, lerp, smooth, height, PIT } from './track.js';
import { G, L, A, B, HCG, RHO, COMP, WETMU, muOf, DRS, TWIN, tgrip, PITV, PI, angd, wearGrip, GEAR, icePower } from './simbase.js';
// AI 주행, 추월, 방어, 피트 판단, DRS 사용
export function addAI(X) {
  const { S, T, opt, rnd, prof, base, wrapD, q0, adv } = X;
  const loosen = (...a) => X.loosen(...a);
  // 드라이버 성향 (게임용 설정). br 늦은 제동(m), ac 탈출 가속, ag 공격, df 방어, wt 빗길, ty 타이어 아낌, er 실수 빈도
  const TYPE = { late: [4, -.012, .95, .7, 0, 1.05, 1.25], exit: [-1.5, .016, .6, .55, 0, 1, .9], save: [-2, .004, .45, .5, .002, .9, .8], rain: [0, 0, .7, .6, .012, 1, .9], wall: [0, .004, .5, .95, 0, 1, .9], even: [.5, .003, .7, .65, .003, .98, .85] };
  const STY = Object.fromEntries('LEC late HAM rain NOR exit PIA save RUS even ANT late VER rain HAD late ALB save SAI wall ALO wall STR rain GAS even COL late LAW wall LIN late OCO wall BEA exit HUL rain BOR save PER save BOT even'.split(' ').reduce((a, k, i, l) => (i % 2 || a.push([k, l[i + 1]]), a), []));
  const styleOf = c => c.sty ??= (([br, ac, ag, df, wt, ty, er]) => ({ br, ac, ag, df, wt, ty, er, id: STY[c.code] || 'even' }))(TYPE[STY[c.code]] || TYPE.even); S.styleOf = styleOf;
  // 피트 계산: 남은 랩을 한 번 멈추는 모든 경우(언제, 어떤 타이어)로 달려 보고 가장 빠른 쪽을 고름
  const LAPT = 88, needsStop = c => S.mustStop && !S.everWet && new Set(c.used).size < 2;
  function bestStop(c, rate = COMP[c.comp].wear * .015 * S.wearMul * styleOf(c).ty) {
    const left = S.laps - c.dist / T.L, f = left % 1 || 1, n = Math.min(60, Math.ceil(left)), n0 = S.plan && S.plan[0], el = S.t - (S.t0 || S.t), eta = n0 && n0.t - el < 40 && (c.player || (c.fc ??= .5 + rnd() * .9) > 1) ? n0.t - el : 1e9, fc = c.player ? 1 : c.fc ??= .5 + rnd() * .9, w0 = (c.wear[0] + c.wear[1] + c.wear[2] + c.wear[3]) / 4, isW = k => k === 'I' || k === 'W', wm = (k, w) => lerp(isW(k) ? 2.2 : 1, .24, Math.min(1, w * 1.6)), kr = rate / (COMP[c.comp].wear * wm(c.comp, S.wet));
    const W = []; let w = S.wet, rn = S.target ?? S.rain; for (let i = 0, t = 0; i < n; i++) { const d = (i ? 1 : f) * LAPT, on = t + d / 2 > eta ? n0.r > 0 : rn > .1; w = clamp(w + (on ? d / 50 * fc : -d / 75 * (.6 + .4 * fc)), 0, 1); W.push(w); t += d; }
    const gl = g => { const x = Math.sqrt(1.88 / g) - 1; return LAPT * (1 + x * (.55 + .35 * Math.max(0, x))); }, lap = (k, wr, i) => gl(muOf(k, W[i]) * wearGrip(Math.min(1.3, wr), k)) + 3 * W[i], run = (k, a, b, wr) => { let t = 0; for (let i = a; i < b; i++) { const q = i ? 1 : f; t += lap(k, wr + kr * COMP[k].wear * wm(k, W[i]) * q * .5, i) * q; wr += kr * COMP[k].wear * wm(k, W[i]) * q; } return t; };
    const hurt = c.fwOff || c.dmg > .12, slowD = (c.fwOff ? 4.5 : 0) + 5 * c.dmg, loss = S.pitLoss + (hurt ? 2.8 : 0), must = needsStop(c), stay = run(c.comp, 0, n, w0) + slowD * left + (must ? 30 : 0); let best = { k: -1, comp: null, t: stay }; const all = {};
    for (let k = 0; k < n - 1; k++) { const a = run(c.comp, 0, k + 1, w0) + loss + slowD * (f + k); for (const x of ['S', 'M', 'H', 'I']) { if (must && c.used.includes(x) && W[k] < .3) continue; const t = a + run(x, k + 1, n, 0); all[k + x] = t; if (t < best.t) best = { k, comp: x, t }; } }
    return { ...best, stay, save: stay - best.t, all, left };
  }
  S.bestStop = bestStop;
  function pitCall(c) { // 피트 입구 전에 랩마다 한 번 결정
    if (c.pitReq || c.pit || c.pitLap === c.lap || c.s < T.L * .78 || c.s > T.L * .92 || S.laps - c.lap < 1.5) return; c.pitLap = c.lap; const b = bestStop(c), st = styleOf(c); if (b.k < 0) return;
    let now = 1e9, comp = null; for (const x of ['S', 'M', 'H', 'I']) if (b.all['0' + x] < now) { now = b.all['0' + x]; comp = x; }
    const i = c.pos - 1, a = S.order[i - 1], q = S.order[i + 1], mate = S.cars.find(o => o !== c && o.ti === c.ti && !o.out); let edge = (rnd() - .5) * .8;
    if (a && !a.pit && c.int < 1.3) edge += .5 + 1.1 * st.ag; if (q && (q.pit || q.pitReq) && q.int < 2.5) edge += .8; if (mate && (mate.pitReq || (mate.pit && !mate.pit.done))) edge -= 3; // 언더컷, 뒤차 피트 견제, 팀 동료와 겹침
    for (const o of S.cars) if (o !== c && !o.human && (o.pitReq || o.pit)) edge -= .3; // 피트가 붐비면 한 랩 미루기도 함
    const g = c.gap + S.pitLoss; for (const o of S.cars) if (o !== c && !o.out && !o.pit && g - o.gap > 0 && g - o.gap < 1.5) edge -= .35; // 합류 지점의 정체
    let next = b.stay; for (const k in b.all) if (k[0] !== '0' || k.length > 2) next = Math.min(next, b.all[k]); if (now - edge < next) { c.pitReq = true; c.nextComp = comp; }
  }
  // 추월 지점: 직선 끝에서 크게 감속하는 곳. b 제동 시작, in 안쪽 방향(1 오른쪽)
  const ZN = S.zones = (() => { const z = [], N = T.N; for (let i = 0; i < N; i++) { if (!(prof[i] > 80 && prof[(i + 8) % N] < prof[i] - 1.5 && prof[(i + 60) % N] < prof[i] - 18)) continue; const b = i * T.ds; if (z.length && b - z[z.length - 1].b < 120) continue; let q = 0; for (let k = 20; k < 260 && !q; k += 4) { const kk = T.at(T.rk, b + k); if (Math.abs(kk) > .008) q = Math.sign(kk); } let mn = 99; for (let k = 0; k < 130; k++) mn = Math.min(mn, prof[(i + k) % N]); if (q) z.push({ b, in: q, q: clamp((prof[i] - mn) / 60, .35, 1) }); } return z; })();
  // 슬립스트림으로 붙고, 제동 지점까지 남은 거리로 나설 때와 쪽을 고름
  function tactic(c, wl, wr) {
    c.ag ??= styleOf(c).ag; let z = null, rb = 1e9; for (const q of ZN) { const d = mod(q.b - c.s, T.L); if (d < rb) { rb = d; z = q; } }
    if (c.tac && c.tac.go && (c.tac.z !== z || rb > 1e3)) { c.tac.late = (c.tac.late || 0) + 1 / 120; if (c.tac.late > 1.6) c.tac = null; else return c.tac; }
    if (rb > 1150 || Math.abs(T.at(T.rk, c.s)) > .0042 || c.v < 45) return c.tac = null;
    let o = null, d = 70; for (const q of S.cars) if (q !== c && !q.pit && !q.loose && !q.out && !q.flip) { const e = wrapD(q.dist - c.dist); if (e > (c.tac?.o === q ? -9 : 4.6) && e < d && (e < 30 || Math.abs(q.lat - c.lat) < 4)) { d = e; o = q; } } if (!o || o.v < c.v - 14 || (o.human && o.brk > .5 && rb > 150)) return c.tac = null;
    const t = c.tac && c.tac.o === o ? c.tac : (c.tac = { o, z, go: 0, side: 0 }); t.z = z; t.d = d; t.rb = rb; const cl = c.v - o.v; t.cl = (t.cl ?? cl) + (cl - (t.cl ?? cl)) * .03;
    const free = sd => { const l = o.lat + sd * 2.5; if (l > wr + .15 || l < -wl - .15) return 0; for (const q of S.cars) if (q !== c && q !== o && !q.pit && !q.out) { const e = wrapD(q.dist - c.dist); if (e > -7.5 && e < d + 9 && Math.abs(q.lat - l) < 2.1) return 0; } return 1; };
    if (t.go) { if (d > 26 || (d > 7 && t.cl < -1.5) || (rb < 45 && d > (o.human ? 3.5 : 5.5))) return c.tac = null; if (d > 5.5 && !free(t.side)) t.go = 0; return t; }
    const tp = rb / Math.max(40, c.v), pw = (c.bat > .3 ? 1 : -.4) - (o.boost ? 1 : 0), pred = d - (t.cl + .7 + c.ag + pw + (c.drs && !o.drs ? 3 : 0)) * tp; // 제동 지점에서 예상되는 간격
    if (d < 9 + Math.max(0, cl) * 1.05 && pred < (rb < 330 ? (2.5 + 5 * c.ag + 3 * (o.pace ? styleOf(c).br - styleOf(o).br : 0) * .15) * z.q : 1)) { const a = free(z.in), b = free(-z.in); t.side = a ? z.in : b && pred < -3 ? -z.in : 0; if (t.side) t.go = 1; }
    return t;
  }
  function aiStep(c, dt) {
    const wet = S.wet, avg = (c.wear[0] + c.wear[1] + c.wear[2] + c.wear[3]) / 4, k = T.at(T.k, c.s), race = T.at(T.race, c.s), gr = Math.sqrt(wearGrip(avg, c.comp) * muOf(c.comp, wet) / base * lerp(.95, 1, smooth(1, 4, S.t - S.t0)));
    const st = styleOf(c), la = c.v * .12 + 1 - (c.dive || 0) - st.br * (1 - .5 * wet) * (c.brk > .1 || c.v > 60 ? 1 : 0); let vt = T.at(prof, c.s + la) * c.pace * gr * (1 - .03 * wet + st.wt * wet) * (1 - .05 * c.dmg - (c.fwOff ? .06 : 0)); if (c.lap === 0) vt *= .95; const cold = S.t - S.t0 < c.react; let want = race, lim = 999, near = 0;
    const wl = T.at(T.wl, c.s) - 1.25, wr = T.at(T.wr, c.s) - 1.25, inStart = S.t - S.t0 < 5; if (Math.abs(c.lat) > (c.lat > 0 ? wr : wl) + 2) vt = Math.min(vt, 24); if (c.lat > wr + .5 || c.lat < -wl - .5) vt = Math.min(vt, 55);
    let chase = 0; // 방어와 실수
    if (!inStart && S.t - S.t0 > 8) {
      for (const o of S.cars) if (o !== c && !o.pit && !o.loose) { const d = wrapD(o.dist - c.dist); if (d < -4.5 && d > -20 && o.v > c.v - 3) chase = Math.max(chase, 1 + d / 20); }
      const vn = T.at(prof, c.s + 95), brakeZone = c.v > vn + 14; if (brakeZone && !c.zone) { c.zone = 1; const pr = .0042 * st.er * (1 + 1.8 * wet) * (1 + 1.6 * chase) * (1 + 2 * Math.max(0, avg - .6)) * (opt.diff === 'hard' ? .6 : opt.diff === 'easy' ? 1.6 : 1); if (rnd() < pr) { c.err = { t: 1.7, sd: T.at(T.rk, c.s + 110) > 0 ? -1 : 1 }; S.events.push({ t: 'err', c }); if (rnd() < .22 + .2 * wet && !S.cars.some(o => o !== c && !o.out && !o.pit && Math.abs(wrapD(o.dist - c.dist) + 12) < 26)) c.err.spin = 1; } } if (!brakeZone && c.v < vn + 2) c.zone = 0;
      if (!brakeZone && Math.abs(T.at(T.rk, c.s)) < .003) { let z = null, rb = 1e9; for (const q of ZN) { const d = mod(q.b - c.s, T.L); if (d < rb) { rb = d; z = q; } }
        if (c.dfz && c.dfz.z !== z) c.dfz = null; if (!c.dfz && z && rb < 520 && rb > 60 && !c.tac?.go) { let at = null, bd = 24; for (const o of S.cars) if (o !== c && !o.pit && !o.loose && !o.out) { const d = wrapD(c.dist - o.dist); if (d > (o.human ? 9 : 5.5) && d < bd) { bd = d; at = o; } } // 옆에 이미 들어온 차에는 막지 않음
          if (at) { const reach = bd - ((at.v - c.v) + 1.5 + (at.drs && !c.drs ? 3 : 0)) * rb / Math.max(40, c.v), side = at.tac?.go && at.tac.o === c ? at.tac.side : 0; if (reach < 2 + 7 * st.df && (!side || side === z.in) && bd > 7) c.dfz = { z, lat: clamp(z.in * (side ? 3.1 : 2.5), -wl, wr) }; } }
        c.def = c.dfz ? 1 : 0; if (c.def) want = c.dfz.lat; } else c.def = 0;
    } if (c.def) near = 1;
    if (c.err) { c.err.t -= dt; vt *= 1.13; want = race + c.err.sd * 5.5; near = 1; if (c.err.spin && c.err.t < .9) { c.err = null; loosen(c); c.r = (rnd() < .5 ? -1 : 1) * (2 + rnd() * 1.6); return; } if (c.err.t < 0) { c.err = null; c.lock = 0; } } else c.lock = 0;
    // 추월 계획: 뒤에 붙어 슬립스트림을 받다가 안쪽(막히면 바깥쪽)으로 나섬
    const tac = !inStart && S.t - S.t0 > 8 && !c.err ? tactic(c, wl, wr) : (c.tac = null); let hold = 0; if (tac) { if (tac.go) { c.side = tac.side; near = 1; if (tac.d > -7) want = tac.o.lat + tac.side * (tac.o.human ? 2.9 : 2.5); c.dive = tac.d > -5 && tac.d < 9 ? (tac.o.human ? 3 : 5 + 9 * c.ag) * (1 - .4 * wet) : Math.max(0, (c.dive || 0) - dt * 14); } else if (tac.d < 45 && tac.rb > 110 && !c.def) { hold = 1; near = 1; want = tac.o.lat; } } if (!tac?.go) c.dive = Math.max(0, (c.dive || 0) - dt * 14);
    c.boost = c.v > 30 && c.v < vt && c.bat > (c.boost ? .04 : .3) && (tac?.go || (tac && tac.d < 24 && tac.rb > 350 && c.ag > .6) || (chase > .45 && (c.def || st.df > .8))) ? 1 : 0; c.bat = clamp(c.bat + dt * (c.boost ? -.053 : c.brk > .1 ? .05 : .006), 0, 1);
    let lo = -99, hi = 99, yv = 99, hl = -99, hh = 99; c.shy = Math.max(0, (c.shy || 0) - dt); const gapB = 2.35 + (c.shy > 0 ? .4 : 0);
    for (const o of S.cars) {
      if (o === c || o.out || (o.pit && o.pit.lat > 9)) continue; const d = wrapD(o.dist - c.dist); const ov = Math.max(0, o.v), slow = o.loose || o.flip || (o.human && ov < c.v - 14) || o.out; if (d < (o.human ? -11 : -7) || d > (slow ? 190 : 60)) continue; const dl = o.lat - c.lat, cl = c.v - ov;
      // 사람이 모는 차: 겹쳐 있거나 바로 앞지른 직후에는 차 한 대 폭을 남기고, 옆으로 움직이는 방향까지 내다봄
      if (o.human && !slow && Math.abs(dl) < 6.5 && (d < 0 || Math.abs(d) <= 6.5 && (Math.abs(dl) > 1.7 || d <= 5.2))) {
        const vl = (-Math.sin(o.th) * o.vx + Math.cos(o.th) * o.vy) * T.at(T.rx, o.s) + (-Math.cos(o.th) * o.vx - Math.sin(o.th) * o.vy) * T.at(T.rz, o.s);
        if (d >= -7 || Math.abs(dl) < 3.2) { const cx = clamp(vl * .35, -1.6, 1.6), gap = 2.75; if (dl > 0) { hi = Math.min(hi, o.lat + Math.min(0, cx) - gap); hh = Math.min(hh, o.lat + Math.min(0, cx) - gap); } else { lo = Math.max(lo, o.lat + Math.max(0, cx) + gap); hl = Math.max(hl, o.lat + Math.max(0, cx) + gap); } near = 1; if (d > .5) yv = Math.min(yv, ov); if (Math.abs(dl) < 2.1 && d > 0) lim = Math.min(lim, ov - 1.5); }
        continue;
      }
      if (slow && d > 5 && !o.gone) { if (Math.abs(o.lat) > 11) continue; const need = o.loose ? 3.4 : 2.7, vl = o.loose ? (-Math.sin(o.th) * o.vx + Math.cos(o.th) * o.vy) * T.at(T.rx, o.s) + (-Math.cos(o.th) * o.vx - Math.sin(o.th) * o.vy) * T.at(T.rz, o.s) : 0, pl = clamp(o.lat + vl * Math.min(1.3, d / Math.max(12, cl)) * .7, -11, 11), l0 = Math.min(o.lat, pl) - need, l1 = Math.max(o.lat, pl) + need; if ((race > l0 && race < l1) || (c.lat > l0 && c.lat < l1)) { const L0 = l0 - .3, R0 = l1 + .3, // 미끄러지는 차가 갈 자리까지 비켜 감
          sL = L0 > -wl - .4, sR = R0 < wr + .4; want = sL && (!sR || Math.abs(L0 - c.lat) < Math.abs(R0 - c.lat)) ? L0 : sR ? R0 : want; near = 1; if ((c.lat > l0 + .9 && c.lat < l1 - .9) || !(sL || sR)) lim = Math.min(lim, Math.sqrt(ov * ov + 2 * 24 * Math.max(0, d - 9))); else lim = Math.min(lim, Math.max(ov + 22, 34)); } continue; }
      if (d > 5.2) {
        if (d < 14 + cl * 1.9 && !(hold && o === tac.o) && Math.abs(o.lat - (race + c.latO)) < 2.15) { // 앞차가 라인에 있음
          const kA = Math.abs(T.at(T.rk, c.s + 60)), left = o.lat - 2.45, right = o.lat + 2.45, okL = left > -wl, okR = right < wr, room = kA < .009 || cl > 6; let side = 0; if (room) { if (okL && okR) side = c.side || (T.at(T.rk, c.s + 120) > 0 ? 1 : -1); else side = okL ? -1 : okR ? 1 : 0; }
          if (side && (cl > -1 || d < 9)) { c.side = side; want = side < 0 ? left : right; near = 1; } else lim = Math.min(lim, o.v + (d - 7.2) * 1.3);
        }
        if (Math.abs(dl) < 2.05 && d < 8 + Math.max(0, cl) * .75) lim = Math.min(lim, o.v + (d - 6.3) * 1.6);
      } else if (Math.abs(dl) < (ov < 20 ? 3.1 : 2.6)) { // 나란히
        const cx = (o.latV || 0) * .25, gapL = gapB + (ov < 20 ? .55 : 0); if (dl > 0) hi = Math.min(hi, o.lat + Math.min(0, cx) - gapL); else lo = Math.max(lo, o.lat + Math.max(0, cx) + gapL); near = 1; if (Math.abs(dl) < 1.98) c.shy = 1.6; if (d > .5) yv = Math.min(yv, ov); if (Math.abs(dl) < 1.9 && d > 0) lim = Math.min(lim, o.v - 1.5);
      }
    }
    if (lo > -99 || hi < 99) { want = lo > hi ? (lo + hi) / 2 : clamp(want, lo, hi); if (yv < 99 && lo > hi + .5 && !inStart) lim = Math.min(lim, Math.max(9, yv - 1.5)); } // 갈 자리가 없으면 속도를 줄여 뒤로 빠짐
    if (!near) c.side = 0; if (inStart && !near) want = c.lat; want = c.err ? want : clamp(want, -wl, wr); if (near && !c.err) vt *= 1 - clamp(Math.abs(want - race) * Math.abs(T.at(T.rk, c.s)) * 1.6, 0, .12);
    const lv = clamp((want - c.lat) * 1.5, -4.2, 4.2) * clamp(c.v / 25, 0, 1); if (near || Math.abs(c.lat - race) > .6) { c.latV += (lv - c.latV) * Math.min(1, dt * 5); if (c.latV > 0 && c.lat > hh - .5) c.latV = Math.max(0, Math.min(c.latV, (hh - c.lat) * 2)); if (c.latV < 0 && c.lat < hl + .5) c.latV = Math.min(0, Math.max(c.latV, (hl - c.lat) * 2)); c.lat += c.latV * dt; } // 사람 차 쪽으로 가던 관성은 바로 멈춤
    else { const rn = T.at(T.race, c.s + c.v * dt); c.latV = (rn - race) / dt; c.lat += c.latV * dt + (race - c.lat) * dt * 1.5; }
    vt = Math.min(vt, lim); let a; const m = 800 + c.fuel;
    if (cold) a = 0; else if (c.v < vt) { const p = (400e3 + (c.boost ? 350e3 * clamp((358 - c.v * 3.6) / 20, 0, 1) : 225e3 * clamp((345 - c.v * 3.6) / 60, 0, 1))) * .97 * (1 - c.dmg * .1) * (1 + st.ac); let tow = 0; for (const o of S.cars) { const d = wrapD(o.dist - c.dist); if (d > 4 && d < 45 && !o.pit && Math.abs(o.lat - c.lat) < 1.8) tow = Math.max(tow, 1 - d / 45); } c.tow = tow; a = Math.min(p / Math.max(c.v, 9) / m, muOf(c.comp, wet) * (6.2 + .0021 * c.v * c.v)) - RHO * c.v * c.v * lerp(c.drs ? .77 : .93, 1.15, wet) * (1 - .24 * tow) / m; a = Math.min(a, (vt - c.v) * 4 + 1); c.thr = clamp(a / 6, .2, 1); c.brk = 0; }
    else { a = Math.max((vt - c.v) * 6, -(14 + .0075 * c.v * c.v) * lerp(1.25, .75, wet)); c.thr = 0; c.brk = clamp(-a / 25, 0, 1); }
    c.v = Math.max(0, c.v + a * dt); c.ax += (a - c.ax) * dt * 8; c.ay = c.v * c.v * T.at(T.rk, c.s); adv(c, dt, k); c.heat += ((c.brk > .2 && c.v > 25 ? 1 : 0) - c.heat) * dt * (c.brk > .2 ? 1.1 : .4);
    const w = COMP[c.comp].wear * S.wearMul * lerp(c.comp === 'I' ? 2.2 : 1, .24, Math.min(1, wet * 1.6)) * st.ty * c.v * dt / T.L * .0147; for (let i = 0; i < 4; i++) c.wear[i] = Math.min(1, c.wear[i] + w * [1.18, .84, 1.14, .84][i]); c.fuel = Math.max(1, c.fuel - c.v * dt / T.L * 1.42); c.spark = c.v > 83 && wet < .3 ? .2 : 0; c.aero += (c.drs - c.aero) * dt * 8;
    let g = 1; while (g < 8 && c.v > GEAR[g] * .98) g++; c.gear = g; c.rpm = clamp(c.v / GEAR[g], .35, 1); c.steer = clamp(L * T.at(T.rk, c.s) * 1.2, -.3, .3);
    pitCall(c);
  }
  function guard(c, dt, v0) { // 앞차가 급제동하면 뒤의 AI도 최대로 제동하고 옆으로 피함
    if (c.loose || c.v < 8) return; for (const o of S.cars) { if (o === c || o.pit || o.gone || o.yo > .5) continue; const d = wrapD(o.dist - c.dist), dl = o.lat - c.lat; if (d < 0 || d > 75 || Math.abs(dl) > 2.5) continue; const ov = Math.max(0, o.v), cl = v0 - ov; if (o.human && d > 3 && d < 9 && Math.abs(dl) < 2.15) c.v = Math.min(c.v, Math.max(0, ov + (d - 6.6) * 1.6)); if (cl <= 0) continue; const room = Math.max(.3, d - 6.6), need = cl * cl / (2 * room); if (need > 13 || (o.human && o.brk > .5 && room < cl * 1.1 + 3)) { c.v = Math.max(ov * .98, Math.min(c.v, v0 - Math.min(need * 1.35 + 8, 75) * dt)); c.brk = 1; c.thr = 0; const w = T.at(dl > 0 ? T.wl : T.wr, c.s) - 1.1, s = dl > 0 ? -1 : 1; if (Math.abs(dl) < 2.3 && c.lat * s < w) c.lat += s * Math.min(3.4, cl * .3) * dt; } } }
  function drsStep(c) { // 감지 지점에서 앞차와 1초 이내면 다음 구간에서 사용 가능
    DRS.forEach((z, i) => { const p = c.pdist ?? c.dist, d0 = mod(p - z.det, T.L), d1 = mod(c.dist - z.det, T.L); if (d1 < 60 && d0 > T.L - 60) { let g = 9; for (const o of S.cars) if (o !== c && !o.pit && !o.gone && !o.out) { const d = wrapD(o.dist - c.dist); if (d > 0) g = Math.min(g, d / Math.max(20, c.v)); } c.drsOk[i] = opt.mode === 'free' || (g < 1.05 && S.order.length && S.order[0].dist > T.L * 1.0 + 200) ? 1 : 0; if (c.player && c.drsOk[i]) S.events.push({ t: 'drsok' }); } }); c.pdist = c.dist;
    c.drsIn = -1; if (S.wet < .25 && !c.pit && !c.loose) DRS.forEach((z, i) => { const d = mod(c.s - z.on, T.L); if (d < z.len) c.drsIn = i; }); const can = c.drsIn >= 0 && c.drsOk[c.drsIn]; c.drsCan = can ? 1 : 0; if (!can) c.drs = 0; else if (!c.player || S.auto) c.drs = c.brk < .05 && c.thr > .5 && Math.abs(T.at(T.rk, c.s + 20)) < .004 ? 1 : 0; }
  Object.assign(X, { aiStep, guard, drsStep });
}
