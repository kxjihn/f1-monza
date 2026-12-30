import { muOf, wearGrip, GEAR } from './sim.js';
// 랩 델타, 코너 안내, 코너별 시간 손실. 기준은 고스트에 저장된 최고 랩(25m마다의 통과 시각)
export const CORNERS = [
  { n: '첫 시케인', a: 740, e: 1100, d: 1 }, { n: '로지아 시케인', a: 1960, e: 2330, d: -1 }, { n: '레스모 1', a: 2390, e: 2690, d: 1 },
  { n: '레스모 2', a: 2735, e: 3040, d: 1 }, { n: '아스카리', a: 3770, e: 4330, d: -1 }, { n: '파라볼리카', a: 4990, e: 5475, d: 1 }];
const SEG = 25, clamp = (x, a, b) => x < a ? a : x > b ? b : x, sgn = (d, n = 3) => { const t = Math.abs(d).toFixed(n); return (+t ? d < 0 ? '-' : '+' : '') + t; };
const E = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };
const tAt = (b, d) => { const k = Math.floor(d / SEG), p = b[k], q = b[k + 1]; return p == null || q == null ? null : p + (q - p) * (d / SEG - k); };
// 구간 하나의 최저 속도, 그 위치, 브레이크를 밟기 시작한 위치
function shape(b, c) {
  const v = []; for (let k = Math.floor(c.a / SEG); k * SEG < c.e; k++) { const dt = b[k + 1] - b[k]; if (!(dt > 0)) return null; v.push([(k + .5) * SEG, SEG / dt]); }
  let lo = 0; v.forEach((p, i) => { if (p[1] < v[lo][1]) lo = i; }); let hi = 0; for (let i = 0; i <= lo; i++) if (v[i][1] > v[hi][1]) hi = i;
  const lim = v[hi][1] * .965; let brk = null; for (let i = hi + 1; i <= lo; i++) if (v[i][1] < lim) { const [x0, v0] = v[i - 1], [x1, v1] = v[i]; brk = x0 + (x1 - x0) * clamp((v0 - lim) / (v0 - v1), 0, 1); break; }
  return { max: v[hi][1] * 3.6, min: v[lo][1] * 3.6, at: v[lo][0], brk, out: v.at(-1)[1] * 3.6 };
}
// 기준 랩과 비교해 코너 하나의 차이와 가장 큰 원인을 고름
export function compare(cur, ref, c, detail = true) {
  const A = tAt(cur, c.a), B = tAt(cur, c.e), a = tAt(ref, c.a), b = tAt(ref, c.e); if ([A, B, a, b].includes(null)) return null;
  const r = { c, t: B - A, d: B - A - (b - a), why: '' }, x = detail && shape(cur, c), y = detail && shape(ref, c); if (!x || !y) return r; r.db = x.brk && y.brk ? x.brk - y.brk : null; r.dm = x.min - y.min; r.dx = x.out - y.out; if (Math.abs(r.d) < .03) return r;
  const half = tAt(cur, y.at) - A - (tAt(ref, y.at) - a), entry = Math.abs(half) >= Math.abs(r.d - half), dm = x.min - y.min, db = x.brk && y.brk ? x.brk - y.brk : 0, m = Math.round(Math.abs(db) / 5) * 5, kv = Math.round(Math.abs(dm)), dx = x.max - y.max;
  if (r.d > 0) r.why = entry && dx <= -8 && dm > -4 ? `들어오는 속도가 ${Math.round(-dx)}km/h 낮아요` : entry && db <= -10 ? `브레이크가 ${m}m 빨랐어요` : dm <= -4 ? `코너 속도가 ${kv}km/h 낮아요` : entry && db >= 10 ? `브레이크가 ${m}m 늦었어요` : entry ? '진입에서 잃었어요' : r.dx <= -3 ? `탈출 속도가 ${Math.round(-r.dx)}km/h 낮아요` : '탈출 가속이 늦어요';
  else r.why = entry && db >= 10 ? `브레이크를 ${m}m 늦췄어요` : dm >= 4 ? `코너 속도가 ${kv}km/h 높아요` : entry ? '진입이 좋아요' : r.dx >= 3 ? `탈출 속도가 ${Math.round(r.dx)}km/h 높아요` : '탈출이 좋아요';
  return r;
}
// 코너 안내 계산: 다음 코너, 목표 속도, 제동 지점까지 거리. 화면과 따로 두어 tools/guidetest.mjs로 정확도를 잼
export function makeGuide(T) {
  const LEAD = { easy: 0, normal: 0, pro: 10 }; let S = null, latch = null; // LEAD: 보조가 없으면 늦었을 때 만회가 안 되므로 그만큼(m) 먼저 알림
  const grip = P => Math.sqrt(wearGrip((P.wear[0] + P.wear[1] + P.wear[2] + P.wear[3]) / 4, P.comp) * muOf(P.comp, S.wet) / S.base);
  const gearAt = v => { let g = 8; while (g > 1 && v < GEAR[g - 1] * .86) g--; return g; };
  // 지금 속도로 계속 가속했을 때 목표 속도선과 만나는 곳 = 제동 지점
  function plan(sim) {
    if (sim !== S) { S = sim; latch = null; CORNERS.forEach(c => c.ap = 0); } const P = S.player;
    const c = CORNERS.find(c => P.s < apex(c) && P.s > c.a - 420); if (c !== latch) latch = null; if (!c) return null; const k = grip(P) * .985, ap = apex(c), tgt = T.at(S.prof, ap) * k, m = 800 + P.fuel, ld = S.aids && S.aids.sc === 0 ? LEAD.pro : 0, line = (s, v) => T.at(S.prof, Math.min(ap, s + v * .1 + ld)) * k;
    const off = P.vx <= tgt * 1.05; if (latch === c) return { c, tgt, d: null, on: !off }; if (off && ap - P.s < 60) return { c, tgt, d: null, on: false };
    let v = Math.max(20, P.vx), s = P.s; if (s > c.a && (v > line(s, v) || P.brk > .3 && !off)) { latch = c; return { c, tgt, d: 0, on: !off }; }
    for (; s < ap; s += 3) { v = Math.min(96, Math.sqrt(v * v + 6 * Math.min(14, (560e3 / v - .6 * v * v) / m))); if (s > c.a && v > line(s, v)) return { c, tgt, d: s - P.s, on: false }; }
    return { c, tgt, d: null, on: false };
  }
  const apex = c => { if (c.ap) return c.ap; let b = 1e9; for (let s = c.a; s < c.e; s += 2) { const v = T.at(S.prof, s); if (v < b - .5) { b = v; c.ap = s; } if (v > b * 1.6) break; } return c.ap; };
  return { plan, apex, gearAt };
}
export function makeCoach(hudEl, T, ghost) {
  const el = E(`<div id="co"><div id="dl" class="n hide"><b></b><u><i></i></u><small></small></div><div id="cg" class="hide"><div class="h"><b></b><span></span></div><div class="q n"><strong></strong><small>km/h</small><strong></strong><small>단</small></div><u><i></i></u></div><div id="cr" class="hide"><b></b><strong class="n"></strong><span></span></div></div>`);
  const tb = E(`<div id="cl" class="hide"><div class="h"><b>코너별 차이</b><small></small></div><ul>${CORNERS.map(c => `<li><span>${c.n}</span><b class="n"></b></li>`).join('')}</ul></div>`); hudEl.append(el, tb);
  const q = (s, r = el) => r.querySelector(s), dl = q('#dl'), cg = q('#cg'), cr = q('#cr'), li = [...tb.querySelectorAll('li b')], old = new Map(), tx = (e, v) => { if (old.get(e) !== v) { old.set(e, v); e.textContent = v; } }, cls = (e, v) => { if (e.className !== v) e.className = v; };
  let S = null, lap = -1, last = 0, now_ = [], prev = null, show = null, seen = 0, hist = [];
  const guide = makeGuide(T);
  const C = {
    // 매 프레임 호출. o.coach === false면 코너 안내만 끔
    update(sim, now, o = {}) {
      if (sim !== S) { S = sim; lap = sim.player.lap; now_ = []; prev = show = null; hist = []; seen = 0; last = 0; }
      const P = S.player; if (P.lap !== lap) { if (now_.some(Boolean)) { prev = { r: now_, lap }; hist.push(prev); } now_ = []; seen = 0; lap = P.lap; }
      const L = ghost.current(), R = ghost.ref(), d = P.dist - P.lap * T.L, race = S.state === 'race';
      while (seen < CORNERS.length && d > CORNERS[seen].e + SEG) { const c = CORNERS[seen], r = L && R && !L.bad && !P.pit ? compare(L.b, R.b, c, R.v === 2) : null; now_[seen++] = r; if (r) show = { r, t: now }; }
      const tick = now - last >= 100; if (tick) last = now;
      // 델타 숫자는 읽기 쉽게 0.1초마다, 코너 안내는 늦지 않게 매 프레임 갱신
      if (tick) {
      const fin = ghost.final(), hold = fin && P.lapT < 4 && fin.lap === P.lap, D = hold ? fin.d : ghost.delta(P); let t = '', k = '';
      if (!race || P.pit) k = 'hide'; else if (P.inv && !hold) { t = '무효 랩'; k = 'y'; } else if (D != null) { t = sgn(D); k = D < 0 ? 'g' : 'r'; } else k = 'hide';
      cls(dl, 'n ' + k); if (k !== 'hide') { tx(q('b', dl), t); tx(q('small', dl), hold ? '이번 랩 결과' : D != null && ghost.time() ? '베스트 대비' : ''); const w = D == null || k === 'y' ? 0 : clamp(Math.abs(D), 0, 1) * 50, i = q('i', dl); i.style.width = w + '%'; i.style.left = (D < 0 ? 50 - w : 50) + '%'; }
      }
      // 코너 안내와 직전 코너 결과는 같은 자리를 나눠 씀
      const g = o.coach !== false && race && !P.pit && P.surf < 3 && P.vx > 12 ? guide.plan(S) : null, near = g && (g.on || (g.d != null ? g.d < 260 : guide.apex(g.c) - P.s < 130)), res = show && now - show.t < 3200 && !(near && (g.on || g.d < 110)) && race && !P.pit;
      cls(cr, res ? (show.r.d < 0 ? 'g' : 'r') : 'hide'); if (res) { tx(q('b', cr), show.r.c.n); tx(q('strong', cr), sgn(show.r.d)); tx(q('span', cr), show.r.why); }
      const vis = near && !res; cls(cg, vis ? g.on ? 'on' : g.d == null ? 'ok' : g.d < 60 ? 'soon' : '' : 'hide');
      if (vis) { tx(q('.h b', cg), (g.c.d < 0 ? '← ' : '') + g.c.n + (g.c.d > 0 ? ' →' : '')); tx(q('.h span', cg), g.on ? '브레이크!' : g.d == null ? '이 속도로 통과' : `${Math.max(10, Math.round(g.d / 10) * 10)}m 뒤 제동`); const s = cg.querySelectorAll('strong'); tx(s[0], String(Math.round(g.tgt * .72) * 5)); tx(s[1], String(guide.gearAt(g.tgt))); q('i', cg).style.width = (g.on || g.d == null ? 100 : clamp(1 - g.d / 260, 0, 1) * 100) + '%'; }
      // 코너별 표: 이번 랩에 지난 코너부터 채우고, 아직 안 지난 코너는 지난 랩 값을 흐리게 남김
      if (!tick) return; const any = now_.some(Boolean) || prev; tb.classList.toggle('hide', !any || S.state === 'done'); if (any) { li.forEach((b, i) => { const r = now_[i] || (i >= seen && prev?.r[i]), stale = !now_[i]; tx(b, r ? sgn(r.d, 2) : '-'); cls(b.parentNode, (r ? r.d < -.015 ? 'g' : r.d > .015 ? 'r' : '' : '') + (stale ? ' st' : '')); }); tx(q('small', tb), '베스트 대비'); }
    },
    // 일시정지와 결과 창에 넣는 표. 비교할 랩이 없으면 빈 문자열
    report() {
      const h = hist.at(-1); const rows = (now_.filter(Boolean).length >= 6 || !h ? now_ : h.r).filter(Boolean); if (!rows.length) return ''; const w = rows.reduce((a, b) => b.d > a.d ? b : a), sum = rows.reduce((a, r) => a + Math.max(0, r.d), 0);
      return `<div class="rep"><h3>코너 분석</h3><p>${w.d > .03 ? `${w.c.n}에서 가장 많이 잃었어요. 코너에서 잃은 시간은 모두 ${sum.toFixed(2)}초예요.` : '모든 코너가 베스트 랩과 거의 같거나 더 빨라요.'}</p><table><tr><th>코너</th><th>차이</th><th>제동 지점</th><th>최저 km/h</th><th>탈출 km/h</th></tr>${rows.map(r => `<tr class="${r.d < -.015 ? 'g' : r.d > .015 ? 'r' : ''}"><td>${r.c.n}${r.why ? `<small>${r.why}</small>` : ''}</td><td class="r n">${sgn(r.d)}</td><td class="r">${r.db == null ? '-' : Math.abs(r.db) < 5 ? '같음' : Math.round(Math.abs(r.db) / 5) * 5 + 'm ' + (r.db < 0 ? '일찍' : '늦게')}</td>${[r.dm, r.dx].map(v => `<td class="r n">${v == null ? '-' : sgn(v, 0)}</td>`).join('')}</tr>`).join('')}</table></div>`;
    },
  };
  return C;
}
