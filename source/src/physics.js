import { clamp, lerp, smooth, height } from './track.js';
import { aidsOf } from './assist.js';
import { G, L, A, B, RHO, COMP, muOf, TWIN, tgrip, wearGrip, GEAR, icePower } from './simbase.js';
// 플레이어 차량 물리: 바퀴 4개를 따로 계산 (하중, 서스펜션, 회전속도, 슬립각, 슬립률)
// 좌표: 오른쪽 +, 앞 +, 회전속도 r은 오른쪽으로 돌 때 +. 바퀴 순서는 왼앞, 오른앞, 왼뒤, 오른뒤
const R = .355, HCG = .3, WX = [-.8, .8, -.7575, .7575], WZ = [A, A, -B, -B], IZ = 1150, IW = [1.1, 1.1, 1.6, 1.6];
const KS = [205e3, 205e3, 185e3, 185e3], CS = 8200, ARB = [95e3, 55e3], IROLL = 190, IPITCH = 1050; // 스프링, 댐퍼, 안티롤바
const PR = .64, FA = .45, SX = .095, SUB = 4;                                  // 최대 접지 슬립률, 물리 한 번에 바퀴를 나눠 계산하는 횟수
const C1 = 1.45, B1 = Math.tan(Math.PI / 2 / C1);           // 타이어 곡선: 슬립 1에서 최대, 그 뒤로 천천히 줄어듦
const curve = x => Math.sin(C1 * Math.atan(B1 * x));
// 자세 제어 단계(끔, 약, 중, 강): front/rear 접지 여유, yaw 회전 안정, lim 개입하는 옆미끄럼(rad), kick 되돌리는 힘, bm 최대 옆미끄럼, fs 앞바퀴 슬립각 여유, cut 급제동 중 조향 감소
const SC = [
  { front: 1.06, rear: 1.13, yaw: .6, lim: .16, kick: 14, bm: 0, fs: 1.35, cut: .1 },
  { front: 1.06, rear: 1.14, yaw: 1.2, lim: .12, kick: 26, bm: 0, fs: 1.25, cut: .2 },
  { front: 1.04, rear: 1.2, yaw: 2.6, lim: .062, kick: 48, bm: .17, fs: 1.15, cut: .42 },
  { front: 1.02, rear: 1.17, yaw: 5, lim: .045, kick: 70, bm: .1, fs: 1, cut: .42 }
];
// 미끄럼 방지 단계: tcs 허용 슬립(키보드는 페달을 조절할 수 없어 끔도 크게 헛도는 것만 막음), pedal 가속 페달을 밟는 속도, ease 도는 중에 더 천천히 밟는 정도
const TC = [{ tcs: 1.8, pedal: 6, ease: .1 }, { tcs: 1.12, pedal: 6.5, ease: .15 }, { tcs: 1, pedal: 5.8, ease: .35 }, { tcs: .7, pedal: 4.6, ease: .5 }];
const ST = [[0, 0], [.2, 0], [.45, .12], [.72, .25]], BK = [0, .35, .7, 0]; // 조향 보조가 섞이는 비율(키를 뗐을 때, 누를 때), 제동 보조 세기
export function addPhysics(X) {
  const { S, T, opt, prof } = X, free = (...a) => X.free(...a), settle = (...a) => X.settle(...a), collide = (...a) => X.collide(...a);
  const loc = {}, wl = {}; let lv, aid, pro; const setAids = o => { lv = aidsOf(o); aid = { ...SC[lv.sc], ...TC[lv.tc], brk: 1.05, bias: .59 }; pro = lv.sc < 2; X.aids = S.aids = lv; }; setAids(opt); S.setAids = setAids; // 레이스 중에도 보조를 바꿀 수 있음
  const mkWheels = c => { c.wh = [0, 1, 2, 3].map(() => ({ load: 2000, sr: 0, sa: 0, use: 0, curb: 0, temp: 70, w: c.vx / R, fx: 0, fy: 0, susp: .01, h: 0, sx: 0, sy: 0, surf: 0, hint: c.hint })); c.bz = .012; c.bzv = c.br = c.brv = c.bp = c.bpv = 0; };
  // 연석의 높이와 요철, 잔디의 울퉁불퉁함
  const at = (k, v) => Math.min(1, 45 / (k * Math.max(1, v))); // 빠를수록 잔 요철은 타이어가 흡수함
  const bump = (w, l, v) => { if (w.surf === 1) { const e = Math.abs(l.lat) - (l.lat > 0 ? T.wr : T.wl)[l.i]; return .034 * smooth(0, .5, e) + .009 * at(11.4, v) * Math.sin(l.s * 11.4); } if (w.surf === 2 || w.surf === 3) return .011 * at(2.3, v) * Math.sin(l.s * 2.3 + l.lat) + .008 * at(5.1, v) * Math.sin(l.s * 5.1 - l.lat * 1.7); return 0; };
  function physics(c, inp, dt) {
    if (c.spinT > 0) { c.spinT -= dt; if (c.spinT <= 0 && (c.vx < -2 || Math.abs(c.r) > .6)) c.spinT = .05; } // 펑크로 도는 동안은 조종이 안 됨
    if (c.yo > .04 || c.vyo > .3 || c.flip || c.spinT > 0) { free(c, dt, c.spinT > 0 ? Math.max(inp.brk * 14, c.vx < 0 ? 14 : 3) : 0); c.pv = 1e9; return; } settle(c, dt);
    if (!c.wh) mkWheels(c); if (Math.abs((c.pv ?? 1e9) - c.vx) > 6) { for (const w of c.wh) { w.w = c.vx / R; w.sx = w.sy = 0; w.hint = c.hint; } c.lk = 0; } // 충돌, 피트, 복귀 뒤에는 바퀴 속도를 맞춤
    const m = 800 + c.fuel, v = Math.max(0, c.vx), wet = S.wet;
    // 공력: 속도 제곱에 비례. DRS를 열면 항력과 뒤 다운포스가 줄고, 앞차 뒤에서는 앞 다운포스가 줄어듦
    if (c.drs && (c.brk > .1 || inp.thr < .3)) c.drs = 0; c.aero += (c.drs - c.aero) * Math.min(1, dt * 9);
    let tow = 0; for (const o of S.cars) if (o !== c && !o.pit) { const d = X.wrapD(o.dist - c.dist); if (d > 4 && d < 45 && Math.abs(o.lat - c.lat) < 1.8) tow = Math.max(tow, 1 - d / 45); } c.tow = tow;
    const beta0 = v > 6 ? Math.atan2(c.vy, v) : 0, yawLoss = 1 - .3 * Math.min(1, Math.abs(beta0) / .35), fs = clamp(FA - c.bp * .9, FA - .03, FA + .04); // 앞으로 숙이면 앞 다운포스가 늘어남
    const clf = 3.75 * fs * yawLoss * (1 - .16 * tow) * (1 - (c.fwOff ? .62 : .35 * c.dmg)), clr = 3.75 * (1 - fs) * yawLoss * (1 - .3 * c.aero) * (1 - .06 * tow) * (1 - .1 * c.dmg), cl = clf + clr, cd = lerp(1.0, .765, c.aero) * (1 - .24 * tow) * (1 + .12 * c.dmg), q = RHO * v * v, DF = q * cl, drag = q * cd + 150;
    const mu0 = muOf(c.comp, wet) * opt.grip;
    // 노면: 바퀴마다 따로
    T.locate(c.x, c.z, c.hint, loc); c.hint = loc.i; c.s = loc.s; c.lat = loc.lat; const sf = T.surface(loc), GR = [1, .96, lerp(.48, .32, wet), .5, .97], RR = [0, 60, 900, 5200, 0], sm = GR[sf]; c.surf = sf;
    const c0 = Math.cos(c.th), s0 = Math.sin(c.th), mus = []; let rollR = 0, kerbs = 0;
    for (let i = 0; i < 4; i++) { const w = c.wh[i]; T.locate(c.x + c0 * WX[i] - s0 * WZ[i], c.z - s0 * WX[i] - c0 * WZ[i], w.hint, wl); w.hint = wl.i; w.surf = T.surface(wl); const h = bump(w, wl, v) * Math.min(1, v / 6); w.hv = clamp((h - w.h) / .022, -.75, .75); w.h += w.hv * dt; w.curb = w.surf === 1 ? Math.min(1, v / 20) : 0; if (w.surf === 1) kerbs++; rollR += RR[w.surf] / 4 + (c.flat === i + 1 ? 2600 : 0); mus[i] = mu0 * GR[w.surf] * 1.13 * wearGrip(c.wear[i], c.comp) * (c.flat === i + 1 ? .38 : 1) * tgrip(c.comp, c.tt[i]) * (i < 2 ? aid.front : aid.rear); }
    if (kerbs && sf === 0) c.surf = 1;
    // 조향: 키보드 입력을 속도에 맞는 조향각으로 변환
    const kmax = mu0 * sm * (G + DF / m) / Math.max(30, v * v), peak = lerp(.082, .075, wet), dmax = clamp(Math.min(L * kmax * .98, .33) + peak, .02, .36);
    // 키를 누르는 동안 조향각이 서서히 커짐. 빠를수록 천천히, 급제동 중에는 각도도 줄임
    const hs = clamp(v / 85, 0, 1), si0 = inp.steer, back = Math.abs(si0) < Math.abs(c.si) || si0 * c.si < 0, sT = inp.analog ? .06 : lerp(.07, .16, hs) * (back ? .4 : 1); c.si += clamp(si0 - c.si, -dt / sT, dt / sT); const dst = dmax * (1 - aid.cut * c.brk * smooth(15, 55, v));
    let tgt = c.si * dst; if (lv.st && !inp.analog && v > 12 && sf < 2) { const la = 6 + v * .26, p = T.pos(c.s + la, lerp(c.lat, T.at(T.race, c.s + la), .6), {}), dx = p.x - c.x, dz = p.z - c.z, X = Math.cos(c.th) * dx - Math.sin(c.th) * dz; tgt = lerp(tgt, clamp(Math.atan(2 * L * X / (dx * dx + dz * dz)) * (1 + v * .006), -dmax, dmax), ST[lv.st][inp.steer ? 1 : 0]); } const beta = v > 6 ? Math.atan2(c.vy, v) : 0; if (!pro) tgt += clamp(beta * .5 + (Math.abs(beta) > .05 ? c.r * -.03 : 0), -.28, .28) * smooth(.03, .1, Math.abs(beta));
    const rate = (Math.abs(tgt) < Math.abs(c.steer) || tgt * c.steer < 0 ? 5.2 : 2.6) * lerp(.24, .085, clamp(v / 80, 0, 1)) * 3; tgt = clamp(tgt, -.42, .42);
    if (v > 9) { const va = Math.atan2(c.vy + c.r * A, c.vx), lm = peak * aid.fs; tgt = clamp(tgt, va - lm, va + lm); } // 앞바퀴 슬립각이 한계를 크게 넘지 않는 만큼만 꺾음 (단계별로 여유가 다름)
    c.steer += clamp(tgt - c.steer, -rate * dt, rate * dt);
    // 변속기
    const wv = clamp((c.wh[2].w + c.wh[3].w) / 2 * R, 0, v * 1.6 + 6), r = v / GEAR[c.gear]; if (c.shift > 0) c.shift -= dt; else if (!inp.manual) { if (r > .985 && c.gear < 8 && inp.thr > .1) { c.gear++; c.shift = .035; } else if (c.gear > 1 && v < GEAR[c.gear - 1] * (inp.thr > .5 ? .72 : .86)) { c.gear--; c.shift = .05; c.blip = 1; } } else { if (inp.up && c.gear < 8) { c.gear++; c.shift = .035; } if (inp.down && c.gear > 1 && v < GEAR[c.gear - 1] * 1.08) { c.gear--; c.shift = .05; c.blip = 1; } } inp.up = inp.down = false;
    const rev = clamp(wv / GEAR[c.gear], v < 14 ? .32 + .4 * c.thr : .2, 1.02); c.rpm += (rev - c.rpm) * Math.min(1, dt * 28);
    let iT = inp.thr, iB = inp.brk; if (BK[lv.bk] && !inp.analog && sf < 2 && v > 20) { const ov = v / (T.at(prof, c.s + v * .1 + 2) * S.pf()) - 1; if (ov > .0 && Math.abs(T.at(T.rk, c.s + v * .15)) > .003) { iT *= 1 - smooth(0, .05, ov) * Math.min(1, BK[lv.bk] * 1.43); if (ov > .03) iB = Math.max(iB, smooth(.03, .16, ov) * BK[lv.bk]); } } // 제동 보조: 코너 한계 속도를 넘으면 가볍게 감속
    { // 키보드는 켜짐과 꺼짐뿐이라 페달을 밟고 떼는 속도를 만들어 줌: 처음에는 빠르게, 끝까지는 천천히. 돌고 있을 때는 가속을 더 천천히 (프로는 거의 그대로)
      const ld = Math.min(1, Math.abs(c.gy || 0) / 2.4), up = inp.analog ? 9 : aid.pedal * (1 - aid.ease * ld) * (1.25 - .5 * c.thr); c.thr += clamp(iT - c.thr, -9 * dt, up * dt); c.brk += clamp(iB - c.brk, -9 * dt, (inp.analog ? 9 : 10 - 5.5 * c.brk) * dt);
    }
    // 동력: 엔진 + 전기모터
    const kmh = v * 3.6; let ers = 0; c.boost = inp.boost && c.bat > .01 && c.thr > .5 && kmh > 40; if (c.thr > .6 && c.bat > .01) ers = c.boost ? 350e3 * clamp((358 - kmh) / 20, 0, 1) : 215e3 * clamp((345 - kmh) / 55, 0, 1) * clamp((c.bat - .05) * 8, 0, 1);
    c.bat = clamp(c.bat - ers * dt / (c.boost ? 6.6e6 : 15e6) + (c.brk > .1 && v > 15 ? 330e3 * dt / 6.6e6 : 0) + (c.thr > .6 && !c.boost && kmh > 300 ? 70e3 * dt / 6.6e6 : 0) + (c.thr < .1 ? 70e3 * dt / 6.6e6 : 0), 0, 1); c.ers = ers;
    let Fd = c.shift > 0 || (inp.manual && r > 1.02) ? 0 : (icePower(clamp(r, .3, 1)) * c.thr + ers * c.thr) / Math.max(v, 9); if (c.fuel <= 0) Fd *= .25; if (inp.limit) Fd *= clamp((22.4 - v) * 1.5, 0, 1);
    // 제동: 접지력에 맞춘 페달 힘. ABS가 항상 켜져 있어 바퀴가 잠기지 않음
    const steer = c.steer, cs = Math.cos(steer), sn = Math.sin(steer), peak1 = [peak, peak, peak * PR, peak * PR], h = dt / SUB, lim0 = mu0 * sm * (m * G + DF);
    const absT = 1, Tb = c.brk * lim0 * aid.brk * R, bias = aid.bias + (pro ? 0 : .12 * smooth(.05, .16, Math.abs(beta0)));
    const grade = opt.flat ? 0 : (height(c.x - s0 * 4, c.z - c0 * 4) - height(c.x + s0 * 4, c.z + c0 * 4)) / 8 + (T.at(T.lift, c.s + 4) - T.at(T.lift, c.s - 4)) / 8, eb = c.thr < .05 ? Math.min(1100, v * 40) * R : 0;
    let Fx = 0, Fy = 0, sAx = 0, sAy = 0, tcs = 0;
    for (let n = 0; n < SUB; n++) {
      // 서스펜션: 차체의 상하, 롤, 피치 움직임이 바퀴별 하중을 만듦 (하중 이동이 여기서 생김)
      const cmp = c.wh.map((w, i) => c.bz + c.br * WX[i] - c.bp * WZ[i] + w.h); let Fz = 0, Mr = 0, Mp = 0;
      for (let i = 0; i < 4; i++) { const w = c.wh[i], o = i ^ 1, vel = c.bzv + c.brv * WX[i] - c.bpv * WZ[i] + w.hv; let F = KS[i] * cmp[i] + CS * vel + ARB[i >> 1] * (cmp[i] - cmp[o]) * .5; if (cmp[i] > .045) F += (cmp[i] - .045) * 9e5; w.load = clamp(F, 0, 26000); w.susp = cmp[i]; Fz += w.load; Mr += w.load * WX[i]; Mp += w.load * WZ[i]; }
      c.bzv += (G + (DF - Fz) / m) * h; c.bz = clamp(c.bz + c.bzv * h, -.08, .09); c.brv += (-Fy * HCG - Mr) / IROLL * h; c.br = clamp(c.br + c.brv * h, -.09, .09); c.bpv += (Fx * HCG + Mp - q * (clf * A - clr * B)) / IPITCH * h; c.bp = clamp(c.bp + c.bpv * h, -.06, .06);
      // 바퀴 회전과 타이어 힘
      const dw = c.wh[2].w - c.wh[3].w, sw = Math.max(c.wh[2].w, c.wh[3].w) * R, Td = Fd * R * Math.min(1, (v + 4) / Math.max(1, sw)) * clamp((GEAR[c.gear] * 1.12 - sw) / 2, 0, 1); Fx = -drag - rollR * Math.min(1, v / 3) - m * G * grade; Fy = 0; let Mz = 0;
      for (let i = 0; i < 4; i++) {
        const w = c.wh[i], f = i < 2, ax2 = i >> 1, vx = c.vx - c.r * WX[i], vy = c.vy + c.r * WZ[i], ux = f ? vx * cs + vy * sn : vx, uy = f ? vy * cs - vx * sn : vy, d = Math.max(Math.abs(ux), 3), fz = w.load, avg = Math.max(300, (c.wh[ax2 * 2].load + c.wh[ax2 * 2 + 1].load) / 2), mu = mus[i] * 1.03 * (1 - .15 * clamp(fz / avg - 1, -1, 1)); // 하중이 몰린 바퀴는 효율이 떨어짐
        // 슬립은 바퀴가 구르는 거리에 따라 서서히 쌓임 (갑자기 튀지 않음)
        const k = Math.min(1, h * (d + 4) / .2); w.sy += (Math.atan2(uy, d) - w.sy) * k; const sy = w.sy / peak1[i];
        let Tq = 0; if (!f) { Tq = Td / 2 - clamp(dw * 200, -650, 650) * (i === 2 ? 1 : -1) - eb / 2; if (aid.tcs) { const cut = clamp((w.sx / SX - aid.tcs * Math.sqrt(Math.max(pro ? .3 : .15, 1 - sy * sy * .8))) * 1.6, 0, 1); if (Td > 0) { Tq -= Td / 2 * cut; tcs = Math.max(tcs, cut); } } }
        let br = Tb * (f ? bias : 1 - bias) / 2; { const want = avg * 2 > 0 ? fz / (avg * 2) : .5; br = lerp(br, br * 2 * want, pro ? .35 : .8); } if (absT) { const room = absT * Math.sqrt(Math.max(.12, 1 - sy * sy * .8)); br *= clamp(1 - (-w.sx / SX - room) * 2.2, .02, 1); }
        const I = IW[i], fmax = mu * fz, kx = fmax * C1 * B1 / SX / d * R; // 바퀴 속도는 음해법으로 풀어 저속에서도 떨리지 않음
        const sxT = clamp((w.w * R - ux) / d, -1, 3), sx1 = sxT / SX, rho = Math.hypot(sx1, sy) || 1e-6, F = fmax * curve(rho), fx = F * sx1 / rho * (!f && sx1 > 0 ? .86 : 1), fy = -F * sy / rho, sg = w.w > .5 ? 1 : w.w < -.5 ? -1 : w.w * 2;
        const w0 = w.w; w.w += h * (Tq - fx * R - br * sg) / (I + h * (R * kx + br * (Math.abs(w0) < .5 ? 2 : 0))); if (br > 50 && w0 > 0 && w.w < 0) w.w = 0;
        w.sx = clamp((w.w * R - ux) / d, -1, 3); w.fx = fx; w.fy = fy; w.sr = w.w <= .01 && ux > 3 ? -1 : w.sx; w.sa = w.sy; w.use = rho < 1 ? Math.hypot(fx, fy) / Math.max(1, fmax) : rho; w.slide = Math.hypot(w.w * R - ux, uy);
        const X1 = f ? fx * cs - fy * sn : fx, Y1 = f ? fy * cs + fx * sn : fy; Fx += X1; Fy += Y1; Mz += WZ[i] * Y1 - WX[i] * X1;
      }
      const ax = Fx / m, ay = Fy / m; sAx += ax / SUB; sAy += ay / SUB; const vx0 = c.vx; c.vx += (ax + c.r * c.vy) * h; c.vy += (ay - c.r * vx0) * h; c.r += Mz / IZ * h; c.r *= 1 - (pro ? 2 : .3) * h;
    }
    const W4 = c.wh, betaN = v > 6 ? Math.atan2(c.vy, v) : 0;
    if (v > 6) { // 자세 제어: 미끄럼각이 커지면 차를 진행 방향으로 되돌림
      const ex = Math.abs(betaN) - aid.lim, kr = sAy / v; c.r += (kr - c.r) * Math.min(1, dt * aid.yaw); { const rm = (sm * mu0 * (G + DF / m) * 1.12) / v; if (Math.abs(c.r) > rm) c.r += (Math.sign(c.r) * rm - c.r) * Math.min(1, dt * 12); } if (ex > 0) { c.r += Math.sign(betaN) * ex * aid.kick * dt; c.vy -= Math.sign(c.vy) * Math.min(Math.abs(c.vy), ex * v * 1.6 * dt); }
      const e2 = Math.abs(betaN) - aid.bm; if (!pro && v > 8 && e2 > 0) { const d = Math.sign(betaN) * e2 * Math.min(1, dt * 10), X0 = c.vx, Y0 = c.vy; c.th -= d; c.vx = X0 * Math.cos(d) + Y0 * Math.sin(d); c.vy = Y0 * Math.cos(d) - X0 * Math.sin(d); c.r *= 1 - Math.min(.6, dt * 7); }
    }
    if (c.vx < 0 && !inp.rev) c.vx = 0; if (v < 7) { const t = 1 - v / 7, kr = c.vx * Math.tan(steer) / L; c.r = lerp(c.r, kr, t * .4); c.vy = lerp(c.vy, kr * B, t * .4); }
    if (inp.rev && c.vx < .6) { c.vx = Math.max(-5, c.vx - 5 * dt); c.r = c.vx * Math.tan(steer) / L; c.vy = 0; for (const w of W4) w.w = c.vx / R; } else if (c.vx < 0) c.vx = Math.min(0, c.vx + 9 * dt);
    c.ax += (sAx - c.ax) * Math.min(1, dt * 14); c.ay += (sAy - c.ay) * Math.min(1, dt * 14); c.gx = c.ax / G; c.gy = c.ay / G; c.df = DF; c.pv = c.vx;
    c.th -= c.r * dt; const fx = -Math.sin(c.th), fz = -Math.cos(c.th), rx = Math.cos(c.th), rz = -Math.sin(c.th); c.x += (fx * c.vx + rx * c.vy) * dt; c.z += (fz * c.vx + rz * c.vy) * dt; c.v = c.vx;
    // 상태 표시용 값: 언더/오버스티어, 휠 잠김, 헛돌기
    const uf = (W4[0].load * Math.abs(W4[0].sa) + W4[1].load * Math.abs(W4[1].sa)) / Math.max(1, W4[0].load + W4[1].load), ur = (W4[2].load * Math.abs(W4[2].sa) + W4[3].load * Math.abs(W4[3].sa)) / Math.max(1, W4[2].load + W4[3].load), uo = uf - ur * 1.06 / PR;
    c.slipF = Math.max(0, uf - peak * .97); c.slipR = Math.max(0, ur - peak * PR * 1.05); c.bal = c.slipF > .012 && uo > .02 ? -1 : c.slipR > .012 && uo < 0 ? 1 : 0; c.slipA = c.slipF * 7 + c.slipR * 9; c.wspin = clamp(Math.max(W4[2].sx, W4[3].sx) / SX - 1.2, 0, 4) * .4 * smooth(2, 6, v); c.tcs = tcs;
    c.lk = c.lock = 0;
    // 마모와 온도: 바퀴별 접지력 사용률, 하중, 미끄러진 양으로 계산
    const isW = c.comp === 'I' || c.comp === 'W', wr0 = COMP[c.comp].wear * S.wearMul * lerp(isW ? 3.2 : 1, isW ? .34 : .5, Math.min(1, wet * 1.6)) * 3.1e-6 * dt, rain = lerp(1, .5, wet); let av = 0, us = 0;
    for (let i = 0; i < 4; i++) {
      const w = W4[i], u = Math.min(1, w.use), over = Math.max(0, w.use - 1.05); us += u / 4; c.wear[i] = Math.min(1, c.wear[i] + wr0 * u * u * u * v * (w.load * (i < 2 ? 5.8 : 4.8) / 7000) * (1 + over * .8) + (i < 2 ? c.lk * dt * .0012 : 0));
      const lr = clamp(w.load / Math.max(1, (W4[i & 2].load + W4[(i & 2) + 1].load) / 2) - 1, -.8, .8), drive = u * u * Math.min(v, 75) * 1.24 * (1 + lr * .3) + Math.min(26, w.slide * 2 * over), tg = 34 + drive * rain * (isW ? 1.05 : 1) + 34 * (1 - Math.min(1, wet)); c.tt[i] += (tg - c.tt[i]) * dt * (tg > c.tt[i] ? .075 : .032); w.temp = c.tt[i]; av += c.tt[i] / 4;
    }
    { const [ta, tb] = TWIN[c.comp]; c.tstate = av < ta - 3 ? -1 : av > tb + 2 ? 1 : 0; }
    c.temp += (us * .9 + .15 - c.temp) * dt * .12; c.fuel = Math.max(0, c.fuel - c.thr * dt * .021 * (.5 + .5 * c.rpm)); c.heat += ((c.brk > .2 && v > 25 ? 1 : 0) - c.heat) * dt * (c.brk > .2 ? 1.1 : .4); const bottom = Math.max(...W4.map(w => w.susp)); c.spark = Math.max(0, (sf === 1 && v > 40 ? .8 : 0) + (v > 82 && wet < .3 ? .25 : 0) + (bottom > .05 && v > 50 ? .5 : 0) + (c.flat && v > 15 ? .8 : 0));
    collide(c, dt); c.pv = Math.abs(c.pv - c.vx) > 6 ? 1e9 : c.vx;
  }
  Object.assign(X, { physics });
}
