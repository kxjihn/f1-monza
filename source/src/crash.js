import { mod, clamp, lerp, smooth, height, PIT } from './track.js';
import { G, L, A, B, HCG, RHO, COMP, WETMU, muOf, DRS, TWIN, tgrip, PITV, PI, angd, wearGrip, GEAR, icePower } from './simbase.js';
// 벽과 차량 충돌, 공중과 뒤집힘, 파편
export function addCrash(X) {
  const { S, T, opt, rnd, prof, base, wrapD, q0, adv } = X;
  function collide(c) {
    const fx = -Math.sin(c.th), fz = -Math.cos(c.th); let hit = 0, side = 0;
    for (const o of [2.4, -2.1]) {
      const l = T.locate(c.x + fx * o, c.z + fz * o, c.hint, {}), lim = (l.lat > 0 ? T.dr[l.i] : T.dl[l.i]) - .95, e = Math.abs(l.lat) - lim; if (e <= 0) continue;
      const sg = Math.sign(l.lat), nx = T.rx[l.i] * sg, nz = T.rz[l.i] * sg; c.x -= nx * e; c.z -= nz * e; let wx = fx * c.vx + Math.cos(c.th) * c.vy, wz = fz * c.vx - Math.sin(c.th) * c.vy; const vn = wx * nx + wz * nz; if (vn <= 0) continue;
      wx -= nx * vn * 1.25; wz -= nz * vn * 1.25; const f = 1 - Math.min(.45, vn * .022); wx *= f; wz *= f; c.vx = wx * fx + wz * fz; c.vy = wx * Math.cos(c.th) - wz * Math.sin(c.th);
      const ta = Math.atan2(-T.tx[l.i], -T.tz[l.i]); let da = mod(ta - c.th + Math.PI, 2 * Math.PI) - Math.PI; if (Math.abs(da) < 1.4) { c.th += clamp(da * Math.min(.3, vn * .03), -.018, .018); } c.r *= .4; if (vn > hit) { hit = vn; side = sg * (o > 0 ? 1 : .6); }
    }
    if (hit > 3) { hurt(c, (hit - 3) * (c.player ? .022 : .01), hit > 9 && side); S.events.push({ t: 'crash', c, v: hit }); shards(c, hit, 0, -2.4); c.wr -= side * Math.min(2.2, hit * .09); if (hit > 17) { c.vyo = Math.min(5, (hit - 9) * .2); c.wr -= side * (1 + rnd() * 2); c.wp += (rnd() - .3) * 1.5; if (c.player || c.loose) c.r += side * (rnd() * 2 - .4) * 1.6; } }
  }
  // ---------- 충돌 물리: 부서짐, 공중, 뒤집힘 ----------
  function hurt(c, d, front) { if (c.rm) return; c.dmg = clamp(c.dmg + d, 0, 1); if (front && !c.fwOff && (c.dmg > .3 || d > .1)) { c.fwOff = true; S.events.push({ t: 'wing', c }); } }
  function shards(c, v, lx, lz) { const n = Math.min(16, v * .9 | 0), cs = Math.cos(c.th), sn = Math.sin(c.th); for (let i = 0; i < n; i++) S.debris.push({ x: c.x + cs * lx + sn * lz, y: c.y + .35, z: c.z - sn * lx + cs * lz, vx: -sn * c.vx * .7 + (rnd() - .5) * v * .8, vy: 1.5 + rnd() * Math.min(6, v * .4), vz: -cs * c.vx * .7 + (rnd() - .5) * v * .8, c }); }
  function settle(c, dt) { // 서스펜션이 롤과 피치를 되돌림
    c.wr += (-c.rl * 95 - c.wr * 9) * dt; c.wp += (-c.pi * 110 - c.wp * 10) * dt; c.rl = clamp(c.rl + c.wr * dt, -.25, .25); c.pi = clamp(c.pi + c.wp * dt, -.2, .2); c.yo = Math.max(0, c.yo + c.vyo * dt); if (c.yo > 0) c.vyo -= 9.81 * dt; else if (c.vyo < 0) c.vyo = 0; }
  function free(c, dt, brake) {
    const air = c.yo > .05, mu = 9.81 * muOf(c.comp, S.wet) * (T.surface(T.locate(c.x, c.z, c.hint, {})) > 1 ? .5 : 1);
    if (!air) { if (c.flip) { const v = Math.hypot(c.vx, c.vy), k = Math.max(0, 1 - 6.5 * dt / Math.max(.01, v)); c.vx *= k; c.vy *= k; c.r *= 1 - dt * 1.4; } else { c.vy -= clamp(c.vy, -mu * dt, mu * dt); c.vx -= clamp(c.vx, -(brake + 1.2) * dt, (brake + 1.2) * dt); c.r -= clamp(c.r, -2.6 * dt, 2.6 * dt); } }
    const vx = c.vx, vy = c.vy; c.th -= c.r * dt; const da = c.r * dt; c.vx = vx * Math.cos(da) + vy * Math.sin(da); c.vy = vy * Math.cos(da) - vx * Math.sin(da);
    c.x += (-Math.sin(c.th) * c.vx + Math.cos(c.th) * c.vy) * dt; c.z += (-Math.cos(c.th) * c.vx - Math.sin(c.th) * c.vy) * dt; c.v = c.vx;
    c.vyo -= 9.81 * dt; c.yo += c.vyo * dt; c.rl += c.wr * dt; c.pi += c.wp * dt;
    if (c.yo <= 0) { c.yo = 0; if (c.vyo < -2.2) { S.events.push({ t: 'land', c, v: -c.vyo }); hurt(c, -c.vyo * .02); shards(c, -c.vyo, 0, 0); c.vyo *= -.3; c.wr *= .55; c.wp *= -.3; } else c.vyo = 0; const up = Math.cos(c.rl) > .1, tg = up ? Math.round(c.rl / (2 * PI)) * 2 * PI : Math.round((c.rl - PI) / (2 * PI)) * 2 * PI + PI; c.wr += ((tg - c.rl) * 60 - c.wr * 8) * dt; c.wp += (-c.pi * 80 - c.wp * 9) * dt; if (!up) c.flip = c.flip || S.t; else if (Math.abs(c.rl - tg) < .2) { c.rl -= tg; c.flip = 0; } }
    const l = T.locate(c.x, c.z, c.hint, {}); c.hint = l.i; c.s = l.s; c.lat = l.lat; c.surf = c.flip ? 1 : T.surface(l); c.thr = 0; c.brk = brake > 2 ? 1 : 0; c.slipA = Math.min(1, Math.abs(c.vy) * .08); c.steer *= 1 - dt * 3; c.ax = c.ay = 0; collide(c, dt);
    if (c.flip && c.player && S.t - c.flip > 2.4 && Math.hypot(c.vx, c.vy) < 3) { S.reset(c); S.events.push({ t: 'righted' }); }
  }
  function looseStep(c, dt) { // 레일에서 튕겨 나온 AI
    c.loose += dt; free(c, dt, c.loose > .25 ? 9 : 2); if (c.flip || c.dmg > .92) { if (c.loose > 1.5 && Math.hypot(c.vx, c.vy) < 1 && !c.out) { c.out = S.t; S.events.push({ t: 'out', c }); } if (c.out) return; }
    if (c.yo > .05 || c.flip) return; const e = angd(c.th, Math.atan2(-T.at(T.tx, c.s), -T.at(T.tz, c.s)));
    if (c.loose > .45 && Math.abs(c.vy) < 1.4 && Math.abs(e) < .45 && c.vx > -1 && Math.abs(c.r) < 1.2) { c.loose = 0; c.dist += wrapD(c.s - mod(c.dist, T.L)); c.v = Math.max(2, c.vx); c.latV = 0; c.r = 0; c.rl = c.pi = 0; }
    else if (Math.hypot(c.vx, c.vy) < 3 && c.loose > 1.4) { c.r = 0; c.th -= clamp(e, -1.1 * dt, 1.1 * dt); c.vx = 1.5; c.vy = 0; }
  }
  // ---------- 차량 간 접촉 ----------
  const HX = .96, HZ = 2.7, IM = 1 / 830, II = 1 / 1500;
  function loosen(c) { if (c.player || c.loose || c.rm) return; c.loose = .001; c.vx = c.v; c.vy = c.latV || 0; c.hint = Math.floor(c.s / T.ds) % T.N; c.r = 0; c.err = null; c.drs = 0; }
  // 히트박스를 나눔: 앞의 4개는 타이어(왼앞, 오른앞, 왼뒤, 오른뒤), 나머지는 앞날개, 노즈, 차체, 뒤쪽, 뒷날개. [오른쪽, 앞, 반폭, 반길이]
  const PARTS = [[-.8, 1.7, .19, .36], [.8, 1.7, .19, .36], [-.76, -1.7, .21, .36], [.76, -1.7, .21, .36], [0, 2.48, .95, .24], [0, 1.7, .32, .62], [0, -.15, .68, 1.28], [0, -1.75, .42, .55], [0, -2.3, .55, .32]];
  const boxes = (c, M) => PARTS.map(([x, z, hx, hz]) => ({ x: c.x + M[0][0] * x + M[1][0] * z, z: c.z + M[0][1] * x + M[1][1] * z, hx, hz }));
  function overlap(p, A, q, B2) { // 방향 상자(OBB) 분리축 검사: 겹친 깊이와 p에서 q로 향하는 방향
    const dx = q.x - p.x, dz = q.z - p.z, r = p.hx + p.hz + q.hx + q.hz; if (dx * dx + dz * dz > r * r) return null; let pen = 1e9, nx = 0, nz = 0;
    for (let k = 0; k < 4; k++) { const [ux, uz] = k < 2 ? A[k] : B2[k - 2], e = p.hx * Math.abs(A[0][0] * ux + A[0][1] * uz) + p.hz * Math.abs(A[1][0] * ux + A[1][1] * uz) + q.hx * Math.abs(B2[0][0] * ux + B2[0][1] * uz) + q.hz * Math.abs(B2[1][0] * ux + B2[1][1] * uz) - Math.abs(dx * ux + dz * uz); if (e <= 0) return null; if (e < pen) { pen = e; const g = dx * ux + dz * uz < 0 ? -1 : 1; nx = ux * g; nz = uz * g; } }
    return { pen, nx, nz, p, q };
  }
  // 타이어 옆면을 세게 받히면 펑크: 차가 돌고 피트에 들어가야 함. dir: 밀리는 방향(차의 오른쪽 +)
  function puncture(c, i, dir, v) {
    if (c.flat || c.rm || c.out || c.fin || c.pit) return; c.flat = i + 1; if (!c.player) loosen(c);
    c.r = dir * (i < 2 ? 1 : -1) * clamp(1.6 + v * .3, 2.4, 4.4); c.spinT = 1.2 + Math.min(.9, v * .08); c.flatT = S.t; c.pitReq = true; c.nextComp ||= S.wet > .35 ? 'I' : c.comp === 'H' ? 'M' : 'H'; S.events.push({ t: 'punct', c, v });
  }
  function contacts() {
    const n = S.cars.length; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (Math.abs(T.at(T.lift, S.cars[i].s) - T.at(T.lift, S.cars[j].s)) > 2.5) continue; // 다리 위와 아래
      const a = S.cars[i], b = S.cars[j], dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 34 || a.pit || b.pit || a.gone || b.gone || (a.rm && b.rm) || a.nc || b.nc || Math.abs(a.yo - b.yo) > .75) continue;
      // 방향 상자(OBB) 분리축 검사
      const A = [[Math.cos(a.th), -Math.sin(a.th)], [-Math.sin(a.th), -Math.cos(a.th)]], B2 = [[Math.cos(b.th), -Math.sin(b.th)], [-Math.sin(b.th), -Math.cos(b.th)]];       let pen = 1e9, nx = 0, nz = 0; // 튕김과 손상은 차 전체 상자로 계산 (검증된 균형 유지), 어느 타이어가 맞았는지는 부품별 상자로 따로 봄
      for (const [ux, uz] of [...A, ...B2]) { const pr = M => HX * Math.abs(M[0][0] * ux + M[0][1] * uz) + HZ * Math.abs(M[1][0] * ux + M[1][1] * uz), d = dx * ux + dz * uz, e = pr(A) + pr(B2) - Math.abs(d); if (e <= 0) { pen = -1; break; } if (e < pen) { pen = e; const g = d < 0 ? -1 : 1; nx = ux * g; nz = uz * g; } } if (pen <= 0) continue;
      const pa = boxes(a, A), pb = boxes(b, B2), over = []; for (let u = 0; u < pa.length; u++) for (let w = 0; w < pb.length; w++) { if (u > 3 && w > 3) continue; const o = overlap(pa[u], A, pb[w], B2); if (!o) continue; o.u = u; o.w = w; over.push(o); }
      let px = 0, pz = 0, pn = 0; const cor = (c, M, o, Mo) => { for (const u of [-1, 0, 1]) for (const w of [-1, 0, 1]) { const X = c.x + M[0][0] * HX * u + M[1][0] * HZ * w, Z = c.z + M[0][1] * HX * u + M[1][1] * HZ * w, qx = X - o.x, qz = Z - o.z; if (Math.abs(qx * Mo[0][0] + qz * Mo[0][1]) <= HX + .02 && Math.abs(qx * Mo[1][0] + qz * Mo[1][1]) <= HZ + .02) { px += X; pz += Z; pn++; } } }; cor(a, A, b, B2); cor(b, B2, a, A); if (pn) { px /= pn; pz /= pn; } else { px = (a.x + b.x) / 2; pz = (a.z + b.z) / 2; }
      const fr = c => c.player || c.loose || c.rm, vel = (c, M) => { const f = fr(c) ? c.vx : c.v, l = fr(c) ? c.vy : clamp(c.latV || 0, -5, 5); return [M[1][0] * f + M[0][0] * l, M[1][1] * f + M[0][1] * l, fr(c) ? -c.r : 0]; }; // 각속도: th 증가 방향
      const va = vel(a, A), vb = vel(b, B2), rax = px - a.x, raz = pz - a.z, rbx = px - b.x, rbz = pz - b.z; // th 회전: v = w * (z, -x)
      const rvx = (vb[0] + vb[2] * rbz) - (va[0] + va[2] * raz), rvz = (vb[1] - vb[2] * rbx) - (va[1] - va[2] * rax), vn = -(rvx * nx + rvz * nz);
      const soft = !a.human && !b.human && !a.loose && !b.loose && vn < 20, mvA = a.out ? 0 : b.out ? 1 : .5, push = (c, X, Z) => { if (c.rm) return; if (c.player || c.loose) { c.x += X; c.z += Z; } else { c.lat += X * T.at(T.rx, c.s) + Z * T.at(T.rz, c.s); c.dist += X * T.at(T.tx, c.s) + Z * T.at(T.tz, c.s); c.s = mod(c.dist, T.L); const q = T.pos(c.s, c.lat, {}); c.x = q.x; c.z = q.z; } };
      push(a, -nx * pen * mvA, -nz * pen * mvA); push(b, nx * pen * (1 - mvA), nz * pen * (1 - mvA)); if (vn <= 0) continue;
      if (soft) { const f = wrapD(b.dist - a.dist) > 0 ? a : b; if (Math.abs(nx * A[1][0] + nz * A[1][1]) > .7) f.v = Math.max(0, f.v - vn * .7); continue; }
      const flats = []; if (vn > (a.player || b.player || a.human || b.human ? 2.8 : 6.5) && !(a.spinT > 0) && !(b.spinT > 0)) for (const o of over) for (const [c, i, M, sg, mine, other] of [[a, o.u, A, -1, va, vb], [b, o.w, B2, 1, vb, va]]) { if (i > 3) continue; const lat = (o.nx * M[0][0] + o.nz * M[0][1]) * sg; if (Math.abs(lat) < .75) continue; const into = -sg * (mine[0] * o.nx + mine[1] * o.nz), them = sg * (other[0] * o.nx + other[1] * o.nz); if (into <= them + .8) flats.push([c, i, Math.sign(lat)]); } // 더 세게 들이받은 쪽은 펑크가 나지 않음
      const ca = raz * nx - rax * nz, cb = rbz * nx - rbx * nz, J = (1.28 * vn) / (2 * IM + ca * ca * II + cb * cb * II), tx = -nz, tz = nx, vt = rvx * tx + rvz * tz, ta = raz * tx - rax * tz, tb = rbz * tx - rbx * tz, Jt = clamp(-vt / (2 * IM + ta * ta * II + tb * tb * II), -J * .38, J * .38);
      const rear = (p, o, M) => p.human && !o.human && ((px - p.x) * M[1][0] + (pz - p.z) * M[1][1]) < -1.6 && Math.abs(nx * M[1][0] + nz * M[1][1]) > .5 && vn < 22; // 뒤에서 받히면 플레이어를 날리지 않고 살짝 밀기만 함
      if (rear(a, b, A) || rear(b, a, B2)) { const p = a.human ? a : b, o = a.human ? b : a, w = Math.max(0, (o.loose ? o.vx : o.v) - p.vx); if (!p.rm) p.vx += Math.min(2.2, w * .22); if (o.rm); else if (o.loose) o.vx = Math.max(0, p.vx - 1); else o.v = Math.max(0, p.vx - 1.5); hurt(o, Math.min(.12, vn * .006), vn > 11); if (vn > 1.5) { shards(o, vn * .5, 0, -2.5); S.events.push({ t: 'touch', c: p, o, v: vn * .7, x: px, z: pz }); } continue; }
      const hit = (c, M, v, sg, cc, ct, lx, lz) => { if (c.rm) return;
        const X = v[0] + sg * (J * nx + Jt * tx) * IM, Z = v[1] + sg * (J * nz + Jt * tz) * IM, w = v[2] + sg * (J * cc + Jt * ct) * II, dv = J * IM; if (!c.player && !c.loose) { if (dv < (a.human || b.human ? 1.5 : 5)) { c.v = Math.max(0, X * M[1][0] + Z * M[1][1]); c.latV = clamp(X * M[0][0] + Z * M[0][1], -3, 3); return; } loosen(c); }
        c.vx = X * M[1][0] + Z * M[1][1]; c.vy = X * M[0][0] + Z * M[0][1]; { const rm = Math.min(5.5, c.player ? .4 + vn * .1 : 5.5); c.r = clamp(-w, -rm, rm); } // 살짝 닿으면 조금만, 세게 부딪히면 크게 돎
         const L1 = (px - c.x) * M[0][0] + (pz - c.z) * M[0][1], F1 = (px - c.x) * M[1][0] + (pz - c.z) * M[1][1]; c.wr += clamp(-Math.sign(L1) * dv * .16, -1.6, 1.6);
        if (vn > 3) { hurt(c, (vn - 3) * (c.player ? .011 : .006), F1 > 1.7 && vn > 6); shards(c, vn * .8, clamp(L1, -.9, .9), -clamp(F1, -2.5, 2.5)); }
        // 바퀴를 타고 오르며 튀어 오름
        if (vn > (a.human || b.human ? 10 : 17) && (F1 > .5 || rnd() < .3)) { const k = clamp((vn - 9) / 22, 0, 1); c.vyo = Math.max(c.vyo, 1.6 + k * 5.2 * (.7 + rnd() * .5)); c.wr += (Math.sign(L1) || 1) * (.3 + k * k * 5) * (rnd() * .9 + .25) * -1; c.wp += (F1 > 0 ? 1 : -1) * k * 1.6 * rnd(); }
      }; hit(a, A, va, -1, ca, ta); hit(b, B2, vb, 1, cb, tb); for (const [c, i, d] of flats) puncture(c, i, d, vn);
      if (vn > 1.2 && (a.player || b.player || vn > 7)) S.events.push({ t: 'touch', c: a.player ? a : b, o: a.player ? b : a, v: vn, x: px, z: pz });
    }
  }
  Object.assign(X, { collide, hurt, shards, settle, free, looseStep, loosen, contacts });
}
