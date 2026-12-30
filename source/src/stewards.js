// 심판: 위협 주행을 판정해 경기 시간에 페널티를 더함
// 기준: FIA 2026 F1 Penalty Guidelines (충돌 유발, 밀어내기 10초·경감 5초, 방어 방향 바꾸기와 위험한 제동 중 이동 5초, 위험 주행 10초)
// 게임용 단순화: 드라이브스루·스톱앤고·벌점 없이 시간 페널티만, 접촉 책임은 옆으로 다가간 속도와 앞뒤 위치로 정함
export function makeStewards(S, T, wrapD) {
  const seen = new Map(), pend = [], side = c => c.lat > 0 ? T.at(T.wr, c.s) : T.at(T.wl, c.s), offTrack = c => Math.abs(c.lat) > side(c) + .8, racing = c => !c.pit && !c.out && !c.gone && !c.fin;
  const hist = c => c.sh ??= { lat: new Float32Array(48).fill(c.lat), i: 0, warn: 0, dir: 0, n: 0, at: c.lat, brk: null, looseT: 0, hitT: -99, cool: {} };
  const vlat = c => { const h = hist(c); return (h.lat[(h.i + 48 - 8) % 48] - h.lat[(h.i + 48 - 40) % 48]) / (32 * S.dt); }; // 접촉 직전 옆 방향 속도
  const once = (c, key, sec) => { const h = hist(c); if (S.t - (h.cool[key] ?? -99) < sec) return false; h.cool[key] = S.t; return true; };
  function give(c, s, why, o) { c.tpen = (c.tpen || 0) + s; if (c.fin) c.fin += s; (c.tpenLog ||= []).push({ s, why, t: S.t }); S.events.push({ t: 'pen', c, o, s, why }); }
  function contact(a, b, v) {
    if (!racing(a) || !racing(b)) return; if ([a, b].some(c => c.spinT > 0 && S.t - c.flatT > .2)) return; // 펑크로 도는 차와의 접촉은 책임을 묻지 않음
    const key = Math.min(a.i, b.i) * 50 + Math.max(a.i, b.i), last = seen.get(key) ?? -99; seen.set(key, S.t); if (S.t - last < 5) return;
    const d = wrapD(b.dist - a.dist), f = d > 0 ? b : a, r = f === a ? b : a; let bad = null, vic = null;
    const spun = c => c.loose && hist(c).looseT > .25 && S.t - hist(c).hitT > 4;
    if (spun(a) !== spun(b)) { bad = spun(a) ? a : b; vic = bad === a ? b : a; } // 혼자 미끄러져 들이받음
    else if (Math.abs(d) > 3.8) { const moved = Math.abs(vlat(f)) > 1.6 && f.brk > .3; if (moved) { bad = f; vic = r; } else if (!f.loose && f.v > 18) { bad = r; vic = f; } }
    else { const ta = vlat(a) * Math.sign(b.lat - a.lat), tb = vlat(b) * Math.sign(a.lat - b.lat); if (ta > .9 && ta > tb + .9) { bad = a; vic = b; } else if (tb > .9 && tb > ta + .9) { bad = b; vic = a; } }
    hist(a).hitT = hist(b).hitT = S.t; if (bad) pend.push({ bad, vic, v, t: S.t, dmg: vic.dmg, lap1: bad.lap === 0 });
  }
  return {
    step(dt, from) {
      for (const c of S.cars) { const h = hist(c); h.i = (h.i + 1) % 48; h.lat[h.i] = c.lat; h.looseT = c.loose ? h.looseT + dt : 0; }
      for (let k = from; k < S.events.length; k++) { const e = S.events[k]; if (e.t === 'touch' && e.c && e.o) contact(e.c, e.o, e.v); }
      for (let k = pend.length - 1; k >= 0; k--) { // 1.5초 뒤 결과를 보고 결정
        const p = pend[k]; if (S.t - p.t < 1.5) continue; pend.splice(k, 1); const serious = !!(p.vic.loose || p.vic.out || p.vic.flip || p.vic.dmg - p.dmg > .1 || offTrack(p.vic));
        if (p.lap1 ? !serious : !serious && p.v < 6 && p.vic.dmg - p.dmg < .04) continue; if (once(p.bad, 'hit', 8)) give(p.bad, serious ? 10 : 5, '충돌 유발', p.vic);
      }
      if ((S.swT = (S.swT || 0) + dt) < .1) return; S.swT = 0; if (S.t - S.t0 < 8) return;
      for (const c of S.cars) {
        if (!racing(c) || c.loose || c.flat) continue; const h = hist(c); let f = null, fd = 26, busy = false; // 가장 가까운 뒤차
        for (const o of S.cars) { if (o === c || !racing(o) || o.loose) continue; const d = wrapD(c.dist - o.dist), dl = o.lat - c.lat;
          if (Math.abs(d) < 4.5 && Math.abs(dl) < 3.2 && offTrack(o) && o.lat * (o.lat - c.lat) > 0 && vlat(c) * Math.sign(dl) > .9 && vlat(o) * Math.sign(dl) < vlat(c) * Math.sign(dl) && once(c, 'off' + o.i, 20)) give(c, 10, '트랙 밖으로 밀어냄', o);
          if (d > 5.5 && d < fd) { fd = d; f = o; } if (d > -40 && d < 4.5 && Math.abs(dl) < 7 || d < 0 && d > -40) busy = true; } // busy: 앞이나 옆에 차가 있어 피하느라 움직일 수 있음
        const rel = c.lat - T.at(T.race, c.s), straight = Math.abs(T.at(T.rk, c.s)) < .003, braking = c.brk > .3;
        // 방어: (레이싱 라인 기준) 옮기고 라인으로 돌아오는 것까지는 허용, 세 번째 방향 바꿈부터 페널티
        if (!f || !straight || braking || busy) { h.dir = 0; h.n = 0; h.at = rel; } else { const m = rel - h.at; if (h.dir && m * h.dir > 0) h.at = rel; else if (Math.abs(m) > 1.8) { h.dir = Math.sign(m); h.at = rel; if (++h.n >= 3 && once(c, 'weave', 15)) give(c, 5, '방어 중 방향을 여러 번 바꿈', f); } }
        // 제동 중 이동과 급제동
        if (!braking || !f || fd > 16 || busy) { h.brk = null; continue; }
        const line = x => Math.abs(x - T.at(T.race, c.s));
        h.brk ??= { lat: c.lat, v: c.v, t: S.t };
        if (Math.abs(c.lat - h.brk.lat) > 1.8 && line(c.lat) > line(h.brk.lat) + 1.2 && f.v > c.v - 2) { h.brk.lat = c.lat; if (once(c, 'mub', 10)) { if (h.warn++) give(c, 5, '제동 중 진로 변경', f); else S.events.push({ t: 'flag', c, o: f, why: '제동 중 진로 변경' }); } }
        if (c.human && straight && c.brk > .7 && fd < 14 && f.v > c.v - 3 && [60, 120, 180, 240, 300].every(q => S.prof[Math.floor(((c.s + q) % T.L) / T.ds) % T.N] > c.v + 3 && Math.abs(T.at(T.rk, c.s + q)) < .004) && once(c, 'brake', 15)) give(c, 10, '직선에서 위험한 급제동', f);
      }
    }
  };
}
