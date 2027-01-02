// 트랙 이탈 심판 (내 차). 기준: FIA 2026 F1 Penalty Guidelines
// - 네 바퀴가 모두 흰 선 밖이면 이탈. 그 랩 기록은 삭제
// - 결승: 1, 2번째는 경고, 3번째는 흑백기, 4번째부터 5초
// - 이탈로 순위를 얻으면 10초. 8초 안에 돌려주면 없음. 코너 안쪽을 가로질러 시간을 벌면 5초
// 밀려났거나 스핀, 벽 충돌, 크게 느려진 이탈은 이득이 없어 횟수에 넣지 않음
const OUT = 1, BACK = .8, GIVEBACK = 8;
export function makeLimits(S, T, wrapD, race) {
  let ex = null, give = null, hitT = -99; S.strikes = 0;
  const edge = c => Math.abs(c.lat) - (c.lat > 0 ? T.at(T.wr, c.s) : T.at(T.wl, c.s));
  const racing = o => !o.pit && !o.out && !o.gone && !o.fin && !o.loose && !o.flat && !(o.spinT > 0);
  const pen = (c, s, why) => { c.tpen = (c.tpen || 0) + s; if (c.fin) c.fin += s; (c.tpenLog ||= []).push({ s, why, t: S.t }); S.events.push({ t: 'pen', c, s, why }); };
  function judge(c) {
    const e = ex; ex = null; if (!race || e.spun || e.t0 - hitT < 2 || hitT >= e.t0) return;
    const passed = e.ahead.filter(o => racing(o) && wrapD(o.dist - c.dist) < -1);
    if (passed.length) { give = { cars: [...new Set([...(give?.cars || []), ...passed])], t: give?.t ?? S.t }; S.events.push({ t: 'giveback', c, o: passed[0] }); return; }
    if (e.min < e.v0 * .55) return; // 추월 없이 크게 느려졌으면 이득이 없음
    if (e.cut > .35) { pen(c, 5, '코너를 가로질러 이득'); return; }
    const n = ++S.strikes; if (n >= 4) pen(c, 5, '트랙 이탈 반복'); else S.events.push({ t: 'strike', c, n });
  }
  return function step(c, dt, from) {
    for (let k = from; k < S.events.length; k++) { const v = S.events[k]; if ((v.t === 'crash' && v.c === c) || (v.t === 'touch' && (v.c === c || v.o === c))) hitT = S.t; }
    if (give) { // 얻은 순위를 돌려주기를 기다림
      const left = give.cars.filter(o => racing(o) && wrapD(o.dist - c.dist) < .5);
      if (!left.length) { give = null; S.events.push({ t: 'gaveback', c }); } else if (S.t - give.t > GIVEBACK || c.fin) { give = null; pen(c, 10, '트랙 밖에서 추월'); }
    }
    S.give = give && { code: (give.cars.find(o => wrapD(o.dist - c.dist) < .5) || give.cars[0]).code, left: Math.max(0, GIVEBACK - (S.t - give.t)) }; // 화면 표시용
    if (c.pit || S.t - S.t0 < 3) { ex = null; return; }
    const d = edge(c);
    if (!ex) {
      if (d <= OUT) return;
      ex = { t0: S.t, v0: Math.max(c.vx, 1), min: c.vx, spun: false, cut: 0, ahead: S.cars.filter(o => { const a = wrapD(o.dist - c.dist); return o !== c && a > -1 && a < 40 && racing(o); }) };
      if (!c.inv) { c.inv = true; S.events.push({ t: 'limits', c }); }
    }
    ex.min = Math.min(ex.min, c.vx); if (c.spinT > 0 || c.flip || c.yo > .3 || c.flat || Math.abs(c.vy) > 7) ex.spun = true;
    const k = T.at(T.k, c.s); if (d > 3 && c.lat * k > 0 && Math.abs(k) > .004 && c.vx > T.at(S.prof, c.s) * 1.05) ex.cut += dt; // 안쪽으로 깊게, 트랙 위에서는 낼 수 없는 속도
    if (d < BACK) judge(c);
  };
}
