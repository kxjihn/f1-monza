// 그래픽 성능 측정: 같은 장면(비 오는 밤, 22대 출발 직후)을 낮음·중간·높음으로 달려 보고 비교. 해상도 자동 조절은 끄고 잼
import { modal } from './hud.js';
const NAME = { low: '낮음', mid: '중간', high: '높음' }, WARM = 1.2, RUN = 5;
// G: { O, save, setQ(q), size(), begin, toGrid, toMenu, sim(), renderer }
export function makeBench(ui, menu, G) {
  const gl = G.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), css = document.createElement('style'); css.textContent = '#bn{left:50%;top:92px;transform:translateX(-50%);background:var(--bg);border-radius:6px;padding:11px 16px;font-size:15px;font-weight:600;text-align:center;position:absolute;z-index:6}.bt td{white-space:nowrap}#bn small{display:block;margin-top:3px;font-size:12px;color:var(--mut)}'; document.head.append(css);
  const el = Object.assign(document.createElement('div'), { id: 'bn' }); let on = false, list, i, t0, prev, ft, gpu, qs, keep, res, cfg;
  const b = Object.assign(document.createElement('button'), { className: 'gh bn', textContent: '그래픽 성능 측정' }); b.onclick = () => start(); menu.el.querySelector('.act').append(b);
  function scene() { const q = list[i]; Object.assign(G.O, { mode: 'race', time: 'night', wet: true, comp: 'I', grid: 11, laps: 5, assist: 'normal' }); G.setQ(q); G.begin(); G.toGrid(); const S = G.sim(); S.auto = S.driver(.96); const inp = { thr: 0, brk: 0, steer: 0 }; for (let k = 0; k < 120 * 30 && !(S.state === 'race' && S.t - S.t0 > 5); k++) S.step(1 / 120, inp); S.events.length = S.debris.length = 0; t0 = prev = null; ft = []; gpu = []; qs = []; el.innerHTML = `성능을 재는 중이에요: ${NAME[q]} (${i + 1}/${list.length})<small>끝날 때까지 이 창을 그대로 두세요. Esc를 누르면 멈춰요.</small>`; }
  function start(qsList = ['low', 'mid', 'high'], c = {}) { cfg = { warm: WARM, run: RUN, ...c }; keep = { ...G.O }; list = qsList; i = 0; res = []; on = true; ui.append(el); scene(); }
  function stop(show) { on = false; for (const q of qs) gl.deleteQuery(q); qs = []; el.remove(); Object.assign(G.O, keep); G.setQ(G.O.q); G.save(); G.toMenu(); if (show) report(); }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  function close() { ft.sort((a, b) => a - b); const w = ft.slice(Math.floor(ft.length * .99)); res.push({ q: list[i], fps: 1000 / avg(ft), low: 1000 / avg(w.length ? w : ft), gpu: gpu.length ? avg(gpu) : null, size: G.size(), n: ft.length }); if (++i < list.length) scene(); else stop(true); }
  // 추천: 60fps 화면에서 여유(16.7ms의 80%)가 있는 가장 높은 단계
  const pick = () => { const ok = r => r.gpu != null ? r.gpu < 13.4 && r.low > 40 : r.fps > 57 && r.low > 40; return (res.filter(ok).pop() || res[0]).q; };
  function report() {
    const p = pick(), top = Math.max(...res.map(r => r.fps)); modal(ui, `<h2>그래픽 성능 측정 결과</h2><p>비 오는 밤에 22대가 함께 달리는 장면으로 쟀어요. 추천: <b>${NAME[p]}</b></p><table class="n bt"><tr><td>그래픽</td><td class="r">평균 fps</td><td class="r">가장 느린 1%</td>${res[0].gpu != null ? '<td class="r">GPU 시간</td>' : ''}<td class="r">해상도</td></tr>${res.map(r => `<tr class="${r.q === p ? 'me' : ''}"><td>${NAME[r.q]}</td><td class="r">${r.fps.toFixed(0)}</td><td class="r">${r.low.toFixed(0)}</td>${r.gpu != null ? `<td class="r">${r.gpu.toFixed(1)}ms</td>` : ''}<td class="r">${r.size}</td></tr>`).join('')}</table>${top > 50 ? `<p>fps는 모니터 주사율보다 높게 나오지 않아요.</p>` : ''}`, [[p === 'mid' ? '중간으로 설정' : NAME[p] + '으로 설정', () => { G.O.q = p; G.setQ(p); G.save(); menu.draw(); }], ['닫기', () => { }]]);
  }
  addEventListener('keydown', e => { if (on && e.code === 'Escape') { e.stopImmediatePropagation(); stop(false); } }, true);
  return {
    get on() { return on; }, get result() { return res; }, start,
    run(t, frame) { // 루프가 매 프레임 이 함수를 거침
      if (!on) return frame(t); let q = null; if (ext && qs.length < 8) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); } frame(t); if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); q.w = t0 != null && t - t0 > cfg.warm * 1000; qs.push(q); }
      while (qs.length && gl.getQueryParameter(qs[0], gl.QUERY_RESULT_AVAILABLE)) { const x = qs.shift(); if (x.w && !gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(x, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(x); }
      if (t0 == null) t0 = t; const el = (t - t0) / 1000; if (el > cfg.warm && prev != null) ft.push(t - prev); prev = t; if (el > cfg.warm + cfg.run) close();
    }
  };
}
