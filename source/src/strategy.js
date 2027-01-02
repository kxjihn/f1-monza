// 피트 전략: 예상 손실 시간, 합류 순위, 권장 타이어 계산과 화면. N으로 다음 타이어 선택
import { TYRES } from './car.js';
import { tt } from './touch.js';
const REL = { S: 1.75, M: 1.08, H: .74 }, CS = ['S', 'M', 'H', 'I', 'W'], slick = c => c in REL, mx = a => Math.max(...a);
const el = S => S.t - (S.t0 || S.t);
export const lossOf = S => (S.pitLoss ?? 10) + (S.player.dmg > .12 || S.player.fwOff ? S.pitFix ?? 2.8 : 0);
// 랩당 마모를 실제 주행에서 재고, 아직 모르면 기본값을 씀
export function wearRate(S) {
  const P = S.player, m = S._wr ??= { d: P.dist, w: mx(P.wear), n: P.stops, c: P.comp }, w = mx(P.wear);
  if (m.n !== P.stops || m.c !== P.comp || w < m.w) { S._wr = { d: P.dist, w, n: P.stops, c: P.comp }; return wearRate(S); }
  const l = Math.max(0, (P.dist - m.d) / S.T.L), pr = (slick(P.comp) ? .0174 * REL[P.comp] : .018) * S.wearMul;
  return Math.max(.002, (w - m.w + pr * .7) / (l + .7));
}
// AI와 같은 계산(ai.js의 bestStop)으로 언제, 어떤 타이어가 빠른지 구함. 1초마다 다시 계산하고, 차이가 0.6초보다 작으면 앞서 권한 계획을 유지
function stopPlan(S, r) {
  const P = S.player, m = S._sp; if (m && S.t - m.t < 1 && m.n === P.stops && m.d === P.fwOff && m.l === P.lap) return m; const a = P.wear.reduce((x, y) => x + y, 0) / 4, w = mx(P.wear), b = S.bestStop(P, r * (w > .02 ? a / w : .85)), cur = P.lap + 1; let k = b.k, comp = b.comp;
  if (m && m.n === P.stops && m.comp && k >= 0 && m.lap >= cur) { const v = b.all[m.lap - cur + m.comp]; if (v != null && v - b.t < .6) { k = m.lap - cur; comp = m.comp; } }
  let alt = 'M', at = 1e9; for (const x of ['S', 'M', 'H', 'I']) if (b.all['0' + x] < at) { at = b.all['0' + x]; alt = x; } return S._sp = { t: S.t, n: P.stops, d: P.fwOff, l: P.lap, k, comp, lap: cur + k, alt, save: b.save };
}
export function plan(S) {
  const P = S.player, race = S.opt.mode === 'race', left = race ? Math.max(0, S.laps - P.dist / S.T.L) : 99, r = wearRate(S), w = mx(P.wear), loss = lossOf(S), n = S.plan && S.plan[0], eta = n ? n.t - el(S) : 1e9;
  const wetSoon = n && n.r > 0 && eta < 40, wet = S.wet > .34 || S.rain > .3, must = S.mustStop && !S.everWet && new Set(P.used).size < 2;
  const sp = race && left > 1 && S.bestStop ? stopPlan(S, r) : null, rec = !sp ? (wet || wetSoon ? 'I' : 'M') : sp.comp || sp.alt;
  const tl = Math.max(0, (.78 - w) / r), ok = !sp || (sp.k >= 0 && sp.save > 1), wrong = !ok ? 0 : wet && slick(P.comp) ? 1 : !slick(P.comp) && S.wet < .2 && S.rain < .1 && !wetSoon ? 1 : 0; // tl: 접지력이 급히 떨어지기 전까지 남은 랩
  let pos = 1, ahead = null, behind = null; const g = P.gap + loss; for (const c of S.cars) if (c !== P && !c.out && !c.gone && !c.fin) { if (c.gap < g) { pos++; if (!ahead || c.gap > ahead.gap) ahead = c; } else if (!behind || c.gap < behind.gap) behind = c; }
  const can = left > 1, go = sp && sp.k >= 0 && sp.save > 1, need = race && can && (go || must), cur = P.lap + 1, lap = Math.max(cur, Math.min(S.laps - 1, sp && sp.k >= 0 ? sp.lap : S.laps - 1));
  return { left, tl, w, r, loss, rec, must, wrong, wet, can, need, now: need && lap <= cur ? 1 : 0, lap, pos, ahead, ga: ahead ? g - ahead.gap : 0, behind, gb: behind ? behind.gap - g : 0, race, eta, n };
}
export function makeStrategy(ui) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: `#pb{display:none!important}
#ps{right:22px;bottom:22px;width:230px;background:var(--bg);border-radius:8px;padding:11px 14px 12px;font-size:13px}#ps.box{box-shadow:inset 0 0 0 2px var(--g)}#ps.now{box-shadow:inset 0 0 0 2px var(--y)}
@media(max-width:1340px){#ps{width:190px;padding:11px 12px 12px}}#ps .h{display:flex;justify-content:space-between;font-size:14px;font-weight:600}#ps .h small{font-size:12px;color:var(--mut);font-weight:500}#ps .c{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin:8px 0 7px}#ps .c span{display:grid;justify-items:center;gap:3px;padding:5px 0 4px;border-radius:4px;color:var(--mut);font-weight:700;font-size:13px;line-height:1}#ps .c i{width:15px;height:15px;border-radius:50%;border:3.5px solid}#ps .c .on{background:#f3f5f8;color:#0a0c10}#ps .c .rec:after{content:"";width:12px;height:2px;background:var(--g);border-radius:1px}
#ps dl{display:grid;grid-template-columns:auto 1fr;gap:3px 10px}#ps dt{color:var(--mut);align-self:center}#ps dd{text-align:right;font-weight:600;white-space:nowrap}#ps dd b{font-size:19px;line-height:1}#ps p{margin-top:7px;font-weight:600;line-height:1.35;color:#d5dae2}#ps.box p{color:var(--g)}#ps.now p{color:var(--y)}` }));
  const h = Object.assign(document.createElement('div'), { id: 'ps' }), hud = ui.querySelector('#hud'); hud.append(h); let S = null, picked = false, last = 0, html = '', stops = 0, pw = false;
  addEventListener('keydown', e => { if (e.code !== 'KeyN' || e.repeat || !S || h.parentNode.classList.contains('hide') || document.querySelector('.mod')) return; const P = S.player; if (P.pit) return; P.nextComp = CS[(CS.indexOf(P.nextComp) + 1) % 5]; picked = true; last = 0; });
  addEventListener('keydown', e => { if (/^Digit[1-5]$/.test(e.code)) picked = true; });
  return {
    update(s, now) {
      if (s !== S) { S = s; picked = false; stops = 0; last = 0; } const P = S.player; if (P.stops !== stops || (pw && !P.pit)) { stops = P.stops; picked = false; } pw = !!P.pit;
      if (now - last < 200 && now >= last) return; last = now; const p = plan(S); if (!P.pit && !P.pitReq && !picked) P.nextComp = p.rec; const nc = P.nextComp || p.rec, box = P.pitReq || P.pit; h.className = box ? 'box' : p.now ? 'now' : '';
      const warn = nc === p.rec ? '' : slick(nc) && p.wet ? `젖은 노면에는 ${TYRES.I.ko}이 나아요` : !slick(nc) && !p.wet && !(p.eta < 40) ? '마른 노면에서는 빨리 닳아요' : p.must && P.used.includes(nc) ? '다른 종류로 바꿔야 해요' : '';
      const msg = P.pit ? `${TYRES[P.pit.sw ? P.comp : nc].ko}${P.pit.sw ? ' 장착' : ' 준비'}` : !p.can ? '남은 랩이 없어 피트인하지 않아요' : warn && box ? warn : box ? '이번 랩 피트인. P로 취소' : p.now ? `지금 피트인하세요. ${warn || 'P로 예약'}` : warn || (!p.race ? 'P로 피트인 예약' : p.need ? `${p.lap}랩에 피트인 권장` : '이 타이어로 끝까지 갈 수 있어요');
      const v = `<div class="h"><span>피트 전략</span><small><kbd>N</kbd>타이어 선택</small></div><div class="c n">${CS.map((c, i) => `<span class="${c === nc ? 'on' : ''} ${c === p.rec && p.can ? 'rec' : ''}"><i style="border-color:${TYRES[c].c}"></i>${i + 1} ${c}</span>`).join('')}</div><dl><dt>${TYRES[nc].ko}</dt><dd>${nc === p.rec && p.can ? '권장' : ''}</dd><dt>예상 손실</dt><dd class="n"><b>${p.loss.toFixed(1)}초</b></dd>${p.race && p.can && !P.pit ? `<dt>합류 예상</dt><dd class="n"><b>P${p.pos}</b>${p.ahead ? ` ${p.ahead.code} 뒤 ${p.ga.toFixed(1)}초` : ''}</dd>` : ''}</dl><p>${tt(msg)}</p>`; if (v !== html) h.innerHTML = html = v;
    }
  };
}
