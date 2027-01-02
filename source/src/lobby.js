import { CIRCUITS, lapChoices } from './circuits.js';
import { TEAMS } from './teams.js';
import { TYRES } from './car.js';
import { makeConn } from './net.js';
import { TOUCH } from './touch.js';
// 친구와 함께 달리기: 방 만들기, 번호로 들어가기, 대기실, 이름표
const E = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };
const DR = TEAMS.flatMap(t => t.dr.map(d => ({ t, code: d[0], name: d[1], num: d[2] }))), dOf = c => DR.find(d => d.code === c) || DR[0];
const OPT = [['track', '서킷', Object.values(CIRCUITS).map(c => [c.id, c.ko])], ['laps', '랩 수', [[3, '3'], [5, '5'], [10, '10'], [26, '26'], [53, '53 (실제)']]], ['time', '시간', [['day', '낮'], ['dusk', '노을'], ['night', '밤']]], ['wet', '날씨', [[false, '맑음'], [true, '비'], ['var', '변화']]], ['ai', 'AI 상대', [[0, '없음'], [10, '10대'], [22, '꽉 채움']]], ['diff', 'AI 실력', [['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']]], ['grid', '출발 위치', [[1, '맨 앞'], [5, 'P5부터'], [11, 'P11부터']]], ['wear', '마모 속도', [['scaled', '랩 수에 맞춤'], ['real', '실제']]]];
const css = `#lob{position:fixed;inset:0;z-index:11;display:flex}#lob .pn{width:min(620px,100%);padding:30px 64px 28px 40px;background:linear-gradient(90deg,rgba(6,8,12,.95),rgba(6,8,12,.88) 82%,rgba(6,8,12,0));overflow:auto;display:flex;flex-direction:column}
#lob h1{font-size:30px;font-weight:700;line-height:1.2}#lob .sub{color:var(--mut);font-size:15px;line-height:1.5;margin:8px 0 18px}#lob label{display:block;font-size:14px;color:var(--mut);margin-bottom:6px}#lob input{font:inherit;font-size:18px;font-weight:600;color:#fff;background:#151a22;border:1px solid #394150;border-radius:4px;padding:11px 14px;width:100%;user-select:text}#lob input:focus{outline:2px solid #fff;outline-offset:1px}#lob input.cd{font:700 34px/1 "Barlow Condensed",sans-serif;letter-spacing:.12em;width:190px;padding:9px 14px}
#lob .bx{border-top:1px solid var(--ln);padding:18px 0}#lob .ln{display:flex;gap:10px;align-items:center;flex-wrap:wrap}#lob .er{color:#ff8b8b;font-size:15px;line-height:1.5;font-weight:600;margin-top:12px}#lob .er:empty{display:none}
#lob .no{display:flex;align-items:flex-end;gap:18px;margin:4px 0 16px}#lob .no b{font:700 76px/.82 "Barlow Condensed",sans-serif;letter-spacing:.05em;user-select:text}#lob ul{list-style:none;padding:0;margin:0 0 14px}#lob li{display:grid;grid-template-columns:5px 1fr auto auto;gap:12px;align-items:center;padding:8px 0;border-top:1px solid var(--ln);font-size:16px}#lob li u{width:5px;height:24px;border-radius:2px}#lob li b{font-weight:700}#lob li span{color:var(--mut);font-size:14px;margin-left:8px}#lob li em{font-style:normal;font-size:14px;font-weight:600;color:var(--mut)}#lob li em.ok{color:var(--g)}#lob li .x{color:var(--mut);font-size:14px;padding:4px 8px;border-radius:4px}#lob li .x:hover{background:rgba(255,255,255,.1);color:#fff}
#lob select{font:inherit;font-size:15px;font-weight:600;color:#fff;background:#151a22;border:1px solid #394150;border-radius:4px;padding:8px 10px}#lob .go:disabled,#lob .gh:disabled{opacity:.45;cursor:default}#lob .rd{font-size:15px;font-weight:600;color:#d5dae2}#lob .rd i{display:none}#lob .act{position:sticky;bottom:-28px;margin:14px 0 -28px;padding:12px 0 20px;background:#07090d}#lob .nt{font-size:14px;color:var(--mut);line-height:1.5;margin-top:12px}
#tags{position:fixed;inset:0;pointer-events:none;z-index:3;overflow:hidden}#tags div{position:absolute;left:0;top:0;padding:3px 8px;border-radius:4px;background:rgba(8,10,14,.78);font-size:14px;font-weight:700;white-space:nowrap;border-left:3px solid;will-change:transform}
#nst{position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:12;background:rgba(10,12,16,.88);border-radius:6px;padding:9px 16px;font-size:15px;font-weight:600}#tw li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`;
export function makeLobby(ui, menu, H) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
  const el = E('<div id="lob" class="hide"><div class="pn"></div></div>'), pn = el.firstChild, tags = E('<div id="tags" class="hide"></div>'), st = E('<div id="nst" class="hide" role="status"></div>'); ui.append(el, tags, st);
  let me = { name: '', drv: 'LEC', comp: 'M' }, err = '', shown = false, busy = false, copied = 0; try { Object.assign(me, JSON.parse(localStorage.getItem('f1me') || '{}')); } catch { } const keep = () => { try { localStorage.setItem('f1me', JSON.stringify(me)); } catch { } };
  const link = new URLSearchParams(location.search).get('room'), pre = /^\d{6}$/.test(link || '') ? link : '';
  const C = makeConn({
    room(r, id) { busy = false; err = ''; const m = r.ms.find(a => a.id === id); if (m) { const tr = r.opts.track, ch = m.drv !== me.drv || tr !== me.track; me.track = tr; me.drv = m.drv; me.comp = m.comp; if (ch && !H.racing()) H.preview(); } H.room(r, id); draw(); },
    start(cfg) { show(false); H.start(cfg); }, data: b => H.data(b), link() { note(); }, end(m, was) { busy = false; err = m; H.ended(was); if (was || shown) show(true); }
  });
  function note() { const t = C.room && !C.up ? '연결이 끊겨 다시 연결하는 중이에요' : ''; st.textContent = t; st.classList.toggle('hide', !t); }
  setInterval(note, 500);
  function show(v) { shown = v; el.classList.toggle('hide', !v); if (v) { menu.show(false); draw(); } }
  const btn = (t, c, f, dis) => { const b = E(`<button class="${c}">${t}</button>`); b.onclick = f; b.disabled = !!dis; return b; };
  const invite = r => `${location.origin}${location.pathname}?room=${r.code}`;
  function draw() { if (!shown) return; const a = document.activeElement, id = a && pn.contains(a) ? a.id : '', y = pn.scrollTop; pn.innerHTML = ''; C.room ? room(C.room) : entry(); pn.scrollTop = y; if (id) pn.querySelector('#' + id)?.focus({ preventScroll: true }); }
  function entry() {
    pn.append(E('<h1>친구와 함께 달리기</h1>'), E('<p class="sub">방을 만들어 번호를 알려 주거나, 받은 번호로 들어가세요. 한 방에 10명까지 들어올 수 있어요.</p>'));
    const n = E('<div class="bx"><label for="ln">내 이름 (8자까지)</label><input id="ln" maxlength="8" autocomplete="off" spellcheck="false"></div>'), ni = n.querySelector('input'); ni.value = me.name; ni.oninput = () => { me.name = ni.value; keep(); };
    const go = o => { me.name = ni.value.trim(); keep(); if (!me.name) { err = '이름을 먼저 적어 주세요.'; draw(); return pn.querySelector('#ln').focus(); } busy = true; err = ''; draw(); C.join({ name: me.name, drv: me.drv, alt: DR.map(d => d.code), ...o }); };
    const j = E('<div class="bx"><label for="lc">방 번호 6자리</label><div class="ln"><input id="lc" class="cd" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="000000"></div></div>'), ci = j.querySelector('input'); ci.value = entry.code ?? pre; ci.oninput = () => { ci.value = entry.code = ci.value.replace(/\D/g, ''); jb.disabled = busy || ci.value.length !== 6; }; const join = () => ci.value.length === 6 && !busy && go({ code: ci.value }), jb = btn('들어가기', 'go', join, busy || ci.value.length !== 6); ci.onkeydown = e => { if (e.key === 'Enter') join(); }; j.querySelector('.ln').append(jb);
    const m = E('<div class="bx"><div class="ln"></div></div>'); m.firstChild.append(btn(busy ? '연결하는 중' : '새 방 만들기', 'gh', () => go({ make: true }), busy)); const e = E('<p class="er" role="alert"></p>'); e.textContent = err; const b = E('<div class="act"></div>'); b.append(btn('메인 메뉴로', 'gh', () => { show(false); err = ''; H.preview(); menu.show(true); })); pn.append(n, j, m, e, b);
  }
  function room(r) {
    const mine = r.ms.find(m => m.id === C.me), host = C.host, race = r.phase === 'race', hostN = r.ms.find(m => m.id === r.host)?.name || ''; if (!mine) return;
    pn.append(E('<label>방 번호</label>')); const no = E(`<div class="no"><b>${r.code}</b></div>`); no.append(btn(copied > Date.now() ? '복사했어요' : '초대 링크 복사', 'gh', async () => { try { await navigator.clipboard.writeText(invite(r)); copied = Date.now() + 1800; draw(); setTimeout(draw, 1900); } catch { err = '복사하지 못했어요. 방 번호를 직접 알려 주세요.'; draw(); } })); pn.append(no);
    const ul = E('<ul></ul>'); for (const m of r.ms) { const d = dOf(m.drv), li = E(`<li><u style="background:${d.t.c1}"></u><div><b></b><span>${d.t.short}, ${d.name} ${d.num}</span></div><em class="${m.on && (m.ready || m.id === r.host) ? 'ok' : ''}">${!m.on ? '연결 끊김' : race && m.race ? '레이스 중' : m.id === r.host ? '방장' : m.ready ? '준비 완료' : '준비 전'}</em></li>`); li.querySelector('b').textContent = m.name + (m.id === C.me ? ' (나)' : ''); if (host && !race && m.id !== C.me) li.append(btn('내보내기', 'x', () => C.send({ t: 'kick', id: m.id }))); ul.append(li); } pn.append(ul);
    const row = (l, x) => { const w = E(`<div class="row"><span>${l}</span></div>`); w.append(x); pn.append(w); };
    if (!race) {
      const s = E(`<select id="ld" aria-label="내 차">${TEAMS.map(t => `<optgroup label="${t.name}">${t.dr.map(d => `<option value="${d[0]}" ${r.ms.some(m => m !== mine && m.drv === d[0]) ? 'disabled' : ''} ${mine.drv === d[0] ? 'selected' : ''}>${t.short}, ${d[1]} ${d[2]}</option>`).join('')}</optgroup>`).join('')}</select>`); s.onchange = () => { C.send({ t: 'me', drv: s.value }); me.drv = s.value; keep(); H.preview(); }; row('내 차', s);
      const op = (k, l, os, v, f) => { const w = E(`<div class="op" role="group" aria-label="${l}"></div>`); for (const [x, t] of os) { const b = btn(t, x === v ? 'on' : '', () => f(x)); b.setAttribute('aria-pressed', x === v); w.append(b); } row(l, w); };
      op('comp', '내 타이어', (r.opts.wet === true ? ['I', 'W'] : ['S', 'M', 'H', 'I', 'W']).map(k => [k, `<i style="background:${TYRES[k].c}"></i>${TYRES[k].ko}`]), r.opts.wet === true && 'SMH'.includes(mine.comp) ? 'I' : mine.comp, v => { me.comp = v; C.send({ t: 'me', comp: v }); });
      pn.append(H.aids());
      for (let [k, l, os] of OPT) { if ((k === 'diff' || k === 'grid') && !r.opts.ai) continue; const tr = r.opts.track || 'monza'; if (k === 'laps') os = lapChoices(tr).map((n, i) => [n, i === 4 ? `${n} (실제)` : `${n}`]); if (host) op(k, l, os, r.opts[k], v => C.send({ t: 'opts', o: { ...r.opts, [k]: v, ...(k === 'track' && !lapChoices(v).includes(r.opts.laps) ? { laps: 5 } : {}) } })); else row(l, E(`<div class="rd">${os.find(o => o[0] === r.opts[k])?.[1] ?? ''}</div>`)); }
      pn.append(E(`<p class="nt">${host ? '레이스 설정은 방장만 바꿀 수 있어요. ' : `레이스 설정은 방장 ${''}<b></b>님이 정해요. `}주행 보조는 각자 골라요. 레이스 중에도 ${TOUCH ? '일시정지 버튼을' : 'Esc를'} 눌러 바꿀 수 있어요.</p>`)); if (!host) pn.lastChild.querySelector('b').textContent = hostN;
    } else pn.append(E(`<p class="nt">지금 레이스가 진행 중이에요. 끝나면 다음 레이스부터 함께 달릴 수 있어요.</p>`));
    const e = E('<p class="er" role="alert"></p>'); e.textContent = err; pn.append(e); const a = E('<div class="act"></div>'), g = r.ms.filter(m => m.id !== r.host && m.on), rd = g.filter(m => m.ready).length;
    if (!race) a.append(host ? btn(g.length ? `레이스 시작 (${rd}/${g.length}명 준비)` : '레이스 시작', 'go', () => C.send({ t: 'start' })) : btn(mine.ready ? '준비 취소' : '준비 완료', mine.ready ? 'gh' : 'go', () => C.send({ t: 'me', ready: !mine.ready }))); else if (host && !mine.race) a.append(btn('레이스 끝내기', 'gh', () => C.send({ t: 'lobby' }))); a.append(btn('방 나가기', 'gh', () => { C.leave(); show(true); })); pn.append(a);
  }
  menu.el.querySelector('.act .go').after(btn('친구와 함께', 'gh', () => show(true))); if (pre) show(true);
  const pool = new Map();
  return {
    C, show, me, get open() { return shown; },
    tags(cars, cam, v, on) { // 친구 차 위 이름표
      tags.classList.toggle('hide', !on); if (!on) { if (pool.size) { pool.forEach(e => e.remove()); pool.clear(); } return; }
      for (const { c } of cars) { if (!c.hid || c.player) continue; let e = pool.get(c); if (!e) { e = E('<div></div>'); e.textContent = c.code; e.style.borderColor = c.team.c1; tags.append(e); pool.set(c, e); } const d = Math.hypot(c.x - cam.position.x, c.z - cam.position.z); v.set(c.x, (c.y || 0) + 1.55, c.z).project(cam); const ok = !c.gone && d < 260 && v.z < 1; e.style.display = ok ? '' : 'none'; if (ok) { e.style.opacity = d > 180 ? (260 - d) / 80 : 1; e.style.transform = `translate(${((v.x + 1) * innerWidth / 2).toFixed(1)}px,${((1 - v.y) * innerHeight / 2).toFixed(1)}px) translate(-50%,-100%) scale(${Math.max(.72, Math.min(1, 40 / d)).toFixed(2)})`; } }
    }
  };
}
