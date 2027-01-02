// 첫 화면(메인 메뉴), 타임어택, 글로벌 랭킹. 레이스·게임 설정 화면은 hud.js의 기존 메뉴를 그대로 씀
import { CIRCUITS, lapChoices } from './circuits.js';
import { PRESET } from './assist.js';
import { TYRES } from './car.js';
import { fmt } from './hud.js';
import { TRACKS } from '../server/rank.js';
const SERVER = 'https://f1-monza.kxjihn.workers.dev';
const apiBase = () => globalThis.F1_API_URL ?? (location.hostname.endsWith('.github.io') ? SERVER : location.protocol.startsWith('http') ? location.origin : '');
const E = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
const tierName = k => k === 'custom' ? '직접 설정' : (PRESET[k] || PRESET.normal)[0];
const day = t => { const d = new Date(t); return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}`; };
const css = `#home,#rk{position:fixed;inset:0;z-index:10;--ac:#f0263a;--box:#121822;--bl:#2b3340}#home{overflow:auto;background:linear-gradient(90deg,rgba(6,9,14,.86),rgba(6,9,14,.6) 28%,rgba(6,9,14,0) 52%)}
#home .col{min-height:100%;display:flex;flex-direction:column;width:min(400px,100%);padding:clamp(16px,5vh,48px) 0 clamp(14px,4vh,40px) max(clamp(20px,4vw,64px),env(safe-area-inset-left))}
.brand{font:800 clamp(30px,6vh,44px)/1 "Barlow Condensed",Pretendard,sans-serif;letter-spacing:.01em;word-spacing:.08em}.brand em{font-style:normal;color:var(--ac)}.brand+small{display:block;margin-top:14px;font-size:13px;font-weight:700;color:var(--mut);letter-spacing:.06em}
#home hr{width:44px;height:4px;border:0;background:var(--ac);margin:clamp(16px,7vh,76px) 0 clamp(10px,3vh,28px)}#home h2{font-size:clamp(28px,6vh,46px);line-height:1.15;font-weight:800}#home .en{margin-top:8px;font-size:15px;font-weight:700;color:var(--mut)}
#home nav{display:grid;gap:10px;margin-top:clamp(16px,6vh,64px);width:min(380px,100%)}#home nav button{display:flex;justify-content:space-between;align-items:center;text-align:left;padding:clamp(10px,2.2vh,19px) 24px;font-size:19px;font-weight:700;border-radius:8px;background:var(--box);border:1px solid var(--bl);transition:background .12s,transform .12s}#home nav button:hover{background:#1d2532}#home nav button:active{transform:scale(.98)}#home nav .race{background:var(--ac);border-color:var(--ac)}#home nav .race:hover{background:#ff3a4d}#home nav .race:after{content:"›";font-size:26px;line-height:.8}
#home .sub2{display:flex;gap:18px;align-items:center;margin-top:18px;color:var(--mut)}#home .sub2 button{color:#a9b1bd;font-size:15px;padding:4px 2px}#home .sub2 button:hover{color:#fff;text-decoration:underline;text-underline-offset:4px}
#home .now{margin-top:auto;padding-top:16px;width:min(380px,100%)}#home .now small{display:block;border-top:1px solid var(--ln);padding-top:18px;font-size:12px;color:var(--mut)}#home .now b{display:block;margin-top:8px;font-size:15px}
#home .tag{position:fixed;right:max(clamp(20px,3vw,48px),env(safe-area-inset-right));top:clamp(16px,5vh,48px);background:var(--box);border:1px solid var(--bl);border-radius:8px;padding:12px 16px;font-size:14px;font-weight:700;color:#aeb6c2;min-width:min(300px,30vw)}
#home .cr{margin-top:12px;font-size:10.5px;line-height:1.5;color:#7d8593;width:min(380px,100%)}
#rk{display:flex;flex-direction:column;overflow:auto;padding:clamp(12px,5vh,52px) max(clamp(12px,3vw,48px),env(safe-area-inset-right)) clamp(12px,3vh,36px) max(clamp(12px,3vw,48px),env(safe-area-inset-left));background:rgba(6,9,14,.7);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
#rk .top{display:flex;justify-content:space-between;align-items:center;margin:0 0 clamp(10px,4vh,44px)}#rk .back{background:var(--box);border:1px solid var(--bl);border-radius:8px;padding:10px 18px;font-size:14px;font-weight:700;color:#cfd5de}#rk .back:hover{color:#fff;background:#1d2532}
#rk .card{background:#111720;border:1px solid var(--bl);border-radius:16px;padding:clamp(14px,3.5vh,34px) clamp(14px,2.6vw,40px);width:100%;max-width:1500px;margin:0 auto;flex:1;min-height:340px;display:flex;flex-direction:column}
#rk .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}#rk h2{font-size:clamp(22px,4.4vh,36px);font-weight:800}#rk .hd p{margin-top:6px;font-size:14px;color:var(--mut)}
#rk .map{display:flex;align-items:center;gap:12px;font-size:13px;font-weight:700;color:var(--mut);text-align:right}#rk .map canvas{width:118px;height:78px}
#rk .bar{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;margin-top:clamp(10px,2.4vh,24px);padding-bottom:clamp(10px,2vh,20px);border-bottom:1px solid var(--bl)}#rk .tabs{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#rk .tabs button{border:1px solid var(--bl);border-radius:8px;padding:9px 18px;font-size:15px;font-weight:700;color:#98a1af}#rk .tabs button:hover{color:#fff}#rk .tabs button.on{background:var(--ac);border-color:var(--ac);color:#fff}#rk .tabs small{font-size:12.5px;color:var(--mut);margin-right:4px}
#rk .list{flex:1;min-height:120px;overflow:auto}#rk table{width:100%;border-collapse:collapse;table-layout:fixed}#rk th{position:sticky;top:0;background:#111720;text-align:left;font-size:12.5px;font-weight:600;color:var(--mut);padding:12px 16px 8px}#rk td{padding:clamp(7px,1.8vh,17px) 16px;border-bottom:1px solid #222a36;font-size:18px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#rk th:first-child{width:14%}#rk th:nth-child(3){width:22%}#rk th:last-child{width:14%}#rk td.n{font-size:23px}#rk td.d{font-size:14px;font-weight:500;color:var(--mut)}#rk tbody tr[tabindex]{cursor:pointer}#rk tbody tr:hover td{background:#19202b}#rk tr:first-child .rk{color:var(--ac)}#rk tr:first-child .tm{color:#3fe0a0}#rk tr.me td{background:#222a38}#rk tr.me td:first-child{box-shadow:inset 4px 0 0 var(--ac)}#rk td em{font-style:normal;font-size:12px;font-weight:700;margin-left:10px;padding:2px 7px;border-radius:4px;background:#2a3444;color:#9fc4ff}
#rk .msg{padding:28px 16px;font-size:15px;line-height:1.6;color:var(--mut)}
#rk .ft{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;padding-top:clamp(10px,2vh,18px)}#rk .my{font-size:15px;font-weight:700;display:flex;flex-wrap:wrap;gap:6px 14px}#rk .my b{font-family:"Barlow Condensed",Pretendard,sans-serif;font-size:19px}#rk .my span{color:var(--mut);font-weight:600}
#rk .set{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-left:auto}#rk label{display:flex;align-items:center;gap:7px;font-size:12.5px;color:var(--mut)}#rk input,#rk select{font:inherit;font-size:15px;font-weight:700;color:#fff;background:#0b0f16;border:1px solid #394150;border-radius:8px;padding:10px 12px;user-select:text}#rk input{width:150px}#rk select{max-width:230px}#rk .start{background:var(--ac);border-radius:8px;padding:13px 34px;font-size:17px;font-weight:800}#rk .start:hover{background:#ff3a4d}#rk .er{width:100%;text-align:right;color:#ff8b8b;font-size:14px;font-weight:600}#rk .er:empty{display:none}
body.ta #ps{display:none!important}
#menu[data-only=race] .row:is([data-k=assist],[data-k=q],[data-k=shake],[data-k=steer],[data-k=autoThr]),#menu[data-only=race] .ad,#menu[data-only=race] .keys,#menu[data-only=race] .sub,#menu[data-only=opts] .row[data-k]:not([data-k=assist],[data-k=q],[data-k=shake],[data-k=steer],[data-k=autoThr]),#menu[data-only=opts] .sub,#menu[data-only=opts] .go,#menu[data-only=opts] .act button:not(.bk,.fs,.bn),#menu[data-only=race] .act .bn{display:none}#menu[data-only] h1{margin-bottom:14px}
@media(max-height:620px){#home .brand+small{margin-top:6px}#home .cr{display:none}#home nav{gap:7px}#home nav button{font-size:16px;padding:9px 18px}#home .sub2{margin-top:10px}#home .now{padding-top:8px}#home .now small{padding-top:8px}#home .now b{margin-top:3px}#rk .map{display:none}#rk td{font-size:15px}#rk td.n{font-size:19px}#rk .card{min-height:0;flex:none}#rk .list{flex:none;max-height:46vh}}
@media(max-height:460px){#home .col{padding-top:10px;padding-bottom:10px}#home .brand{font-size:24px}#home .brand+small{display:none}#home hr{margin:8px 0 6px}#home h2{font-size:22px}#home .en{margin-top:2px;font-size:12px}#home nav{margin-top:10px;gap:6px}#home nav button{padding:7px 16px;font-size:15px}#home .sub2{margin-top:6px}#home .now{padding-top:6px}#home .now small{padding-top:6px}#home .now b{margin-top:2px;font-size:13px}}
@media(max-width:760px){#home .tag{display:none}#rk th:last-child,#rk td.d{display:none}#rk td,#rk th{padding-left:8px;padding-right:8px}#rk th:nth-child(3){width:34%}#rk .set{margin-left:0}}
@media(orientation:portrait){#home{background:linear-gradient(180deg,rgba(6,9,14,.5),rgba(6,9,14,0) 22%,rgba(6,9,14,.82) 52%)}#home .col{justify-content:flex-end;padding-right:20px}#home hr{margin-top:auto}}`;

export function makeFront(ui, O, H) { // H: menu, T, save, length(), start(cfg), chase(data), session()
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
  const home = E('<div id="home" class="hide"></div>'), rk = E('<div id="rk" class="hide"></div>'); ui.append(home, rk);
  let view = 'home', visible = true, track = O.track, scope = 'same', data = null, fail = '', req = 0, pick = 'auto', err = '';
  let uid = ls.get('f1uid'); if (!/^[0-9a-f]{32}$/.test(uid)) { uid = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); ls.set('f1uid', uid); }
  O.rname ??= (ls.get('f1me')?.name || '');
  const tier = () => O.assist in PRESET || O.assist === 'custom' ? O.assist : 'normal';
  const api = async (path, body) => { const b = apiBase(); if (!b) throw new Error('offline'); const r = await fetch(b + path, body ? { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(10000) } : { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  const own = (t, k) => ls.get(`f1ghost_ta_${t}_${k}`); // 이 기기의 타임어택 최고 기록
  const sentKey = (t, k) => `f1sent_${t}_${k}`;
  async function upload(t, k, rec) { const d = await api('/api/rank', { uid, name: O.rname.trim(), track: t, tier: k, time: +rec.t.toFixed(3), ghost: { p: rec.p, b: rec.b } }); ls.set(sentKey(t, k), rec.t); return d; }
  async function flush(t) { // 서버에 못 올린 기록(연결이 끊겼을 때 등)을 다시 올림
    if (!apiBase() || !O.rname.trim()) return; for (const k of [...Object.keys(PRESET), 'custom']) { const r = own(t, k), s = ls.get(sentKey(t, k)); if (r && (!s || r.t < s - 1e-6)) await upload(t, k, r).catch(() => { }); }
  }

  const show = () => { home.classList.toggle('hide', !(visible && view === 'home')); rk.classList.toggle('hide', !(visible && (view === 'ta' || view === 'global'))); const m = visible && (view === 'race' || view === 'raceset' || view === 'opts'); H.menu.el.classList.toggle('hide', !m); H.menu.only(view === 'raceset' ? 'race' : view === 'opts' ? 'opts' : ''); };
  function go(v) { view = v; err = ''; show(); if (v === 'home') drawHome(); else if (v === 'ta' || v === 'global') load(); else H.menu.draw(); }
  H.menu.show = v => { visible = v; show(); if (v) { if (view === 'home') drawHome(); else if (view === 'ta' || view === 'global') load(); } };

  function drawHome() {
    const C = CIRCUITS[O.track] || CIRCUITS.monza, km = (TRACKS[C.id] / 1000).toFixed(2);
    const now = O.mode === 'free' ? ['자유 주행'] : [`${lapChoices(C.id).includes(O.laps) ? O.laps : 5}랩`]; now.push(O.wet === true ? '비' : O.wet === 'var' ? '날씨 변화' : '맑음', TYRES[O.comp]?.ko || '미디엄');
    home.innerHTML = `<div class="col"><div class="brand"><em>F1</em> ${C.title}</div><small>RACING SIMULATOR</small><hr><h2>${C.ko} 서킷</h2><p class="en">${C.title} CIRCUIT / ${km} KM</p><nav><button class="race">레이스 시작</button><button class="ta">타임어택</button><button class="gr">글로벌 랭킹</button></nav><div class="sub2"><button class="rs">레이스 설정</button><span>·</span><button class="gs">게임 설정</button></div><div class="now"><small>현재 설정</small><b>${now.join(' / ')}</b><p class="cr">비공식 팬 제작 테스트 버전. 서킷 데이터: TUMFTM (LGPL-3.0, © OpenStreetMap contributors), bacinger/f1-circuits (MIT). 고도: Terrain Tiles on AWS.</p></div></div><div class="tag">01 / MAIN MENU</div>`;
    const on = (c, f) => home.querySelector(c).onclick = f; on('.race', () => go('race')); on('.rs', () => go('raceset')); on('.gs', () => go('opts')); on('.ta', () => { track = O.track; pick = 'auto'; go('ta'); }); on('.gr', () => go('global')); home.querySelector('.race').focus({ preventScroll: true });
  }

  async function load() {
    const n = ++req, t = track, v = view; data = null; fail = ''; draw();
    try {
      await flush(t); const d = v === 'global' ? await api(`/api/champions?uid=${uid}`) : await api(`/api/rank?track=${t}&tier=${scope === 'same' ? tier() : 'all'}&uid=${uid}`);
      if (n !== req) return; data = d;
    } catch (e) { if (n !== req) return; fail = !apiBase() ? '파일로 연 게임이라 글로벌 랭킹에 연결할 수 없어요. 기록은 이 기기에만 저장돼요.' : '랭킹 서버에 연결하지 못했어요. 기록은 이 기기에 저장되고, 연결되면 올라가요.'; }
    draw();
  }
  const row = (cells, cls = '') => { const tr = E('<table><tbody><tr></tr></tbody></table>').querySelector('tr'); tr.className = cls; for (const [text, c] of cells) { const td = document.createElement('td'); td.className = c || ''; td.textContent = text; tr.append(td); } return tr; };
  const table = (heads, rows) => { const t = E(`<table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody></tbody></table>`); t.lastChild.append(...rows); return t; };
  function draw() {
    if (view !== 'ta' && view !== 'global') return;
    const C = CIRCUITS[view === 'global' ? O.track : track], g = view === 'global', a = document.activeElement, id = a && rk.contains(a) ? a.id : '', sel = id === 'rn' ? a.selectionStart : null;
    rk.innerHTML = `<div class="top"><div class="brand"><em>F1</em> ${C.title}</div><button class="back">처음 화면</button></div><div class="card"><div class="hd"><div><h2>${g ? '글로벌 랭킹' : '타임어택 랭킹'}</h2><p>${g ? '서킷마다 가장 빠른 드라이버. 줄을 누르면 그 서킷의 전체 순위를 봐요.' : '서킷별 최고 유효 랩 기록. 맑음, 소프트 타이어, 마모 없음으로 모두 같은 차예요.'}</p></div>${g ? '' : `<div class="map"><span>${(TRACKS[C.id] / 1000).toFixed(2)} KM</span><canvas width="236" height="156"></canvas></div>`}</div>${g ? '' : '<div class="bar"><div class="tabs ts"></div><div class="tabs sc"></div></div>'}<div class="list"></div><div class="ft"></div></div>`;
    rk.querySelector('.back').onclick = () => go('home');
    const list = rk.querySelector('.list'), ft = rk.querySelector('.ft'), btn = (box, text, on, f, bid) => { const b = E(`<button class="${on ? 'on' : ''}" aria-pressed="${on}" id="${bid}"></button>`); b.textContent = text; b.onclick = f; box.append(b); };
    const msg = t => { const p = E('<p class="msg"></p>'); p.textContent = t; list.append(p); };
    const pressable = (tr, f) => { tr.tabIndex = 0; tr.onclick = f; tr.onkeydown = e => { if (e.key === 'Enter') f(); }; };
    if (g) {
      const rows = Object.values(CIRCUITS).map(c => { const d = data?.[c.id], f = d?.first, tr = row([[c.ko, 'rk'], [f ? f.name : data ? '아직 기록 없음' : '', ''], [f ? fmt(f.time) : '-:--.---', 'n tm'], [d?.mine ? `내 순위 #${d.mine.rank} / ${d.total}` : '', 'd']], d?.mine?.rank === 1 ? 'me' : ''); pressable(tr, () => { track = c.id; scope = 'all'; pick = 'auto'; go('ta'); }); return tr; });
      list.append(table(['서킷', '1위 드라이버', '랩타임', '내 순위'], rows)); if (fail) msg(fail);
      const b = E('<div class="set"><button class="start">타임어택</button></div>'); b.firstChild.onclick = () => { track = O.track; scope = 'same'; pick = 'auto'; go('ta'); }; ft.append(b); return;
    }
    // 작은 서킷 지도
    { const x = rk.querySelector('canvas').getContext('2d'), p = C.data.center; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } const k = Math.min(224 / (x1 - x0), 144 / (z1 - z0)); x.strokeStyle = '#e8ebf0'; x.lineWidth = 5; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(118 + (p[i] - (x0 + x1) / 2) * k, 78 + (p[i + 1] - (z0 + z1) / 2) * k); x.closePath(); x.stroke(); }
    const ts = rk.querySelector('.ts'); for (const c of Object.values(CIRCUITS)) btn(ts, c.ko, c.id === track, () => { track = c.id; pick = 'auto'; load(); }, 'tk-' + c.id);
    const sc = rk.querySelector('.sc'); sc.append(E(`<small>동일 조건: 주행 보조 ${tierName(tier())}</small>`)); btn(sc, '동일 조건', scope === 'same', () => { scope = 'same'; pick = 'auto'; load(); }, 'sc-same'); btn(sc, '전체', scope === 'all', () => { scope = 'all'; pick = 'auto'; load(); }, 'sc-all');
    // 서버에 못 연결하면 이 기기 기록만 보여 줌
    const kinds = scope === 'same' ? [tier()] : [...Object.keys(PRESET), 'custom'], local = kinds.map(k => ({ k, r: own(track, k) })).filter(a => a.r).sort((a, b) => a.r.t - b.r.t)[0];
    const rows = data ? data.rows : fail && local ? [{ rank: '-', name: O.rname || '나', time: local.r.t, date: 0, id: 'local', tier: local.k }] : [], me = data?.me || 'local', mine = data?.mine;
    const chase = rows.find(r => r.rank === +pick), auto = local ? 'mine' : rows.length && data ? '1' : 'none', cur = pick === 'auto' || pick !== 'none' && pick !== 'mine' && !chase ? auto : pick;
    if (rows.length) list.append(table(['순위', '드라이버', '랩타임', '기록일'], rows.map(r => { const tr = row([[r.rank === '-' ? '-' : String(r.rank).padStart(2, '0'), 'rk'], [r.name], [fmt(r.time), 'n tm'], [r.date ? day(r.date) : '', 'd']], r.id === me ? 'me' : ''); if (scope === 'all') { const s = document.createElement('em'); s.textContent = '보조 ' + tierName(r.tier); tr.children[1].append(s); } if (data && +cur === r.rank) { const s = document.createElement('em'); s.textContent = '고스트 상대'; tr.children[1].append(s); } if (data) { pressable(tr, () => { pick = String(r.rank); draw(); }); tr.id = 'row-' + r.rank; } return tr; })));
    if (!data && !fail) msg('랭킹을 불러오는 중이에요'); else if (fail) msg(fail); else if (!rows.length) msg('아직 기록이 없어요. 첫 번째 기록의 주인이 되어 보세요.');
    const my = E('<div class="my"></div>');
    if (mine) my.innerHTML = `<div>내 순위 <b>#${mine.rank}</b></div><div>최고 기록 <b>${fmt(mine.time)}</b></div>${mine.rank > 1 ? `<div><span>1위까지</span> <b>+${(mine.time - data.rows[0].time).toFixed(3)}</b></div><div><span>${mine.rank - 1}위까지</span> <b>+${mine.ahead.toFixed(3)}</b></div>` : ''}`;
    else if (local) my.innerHTML = `<div>이 기기 최고 기록 <b>${fmt(local.r.t)}</b></div>`; else my.innerHTML = '<div><span>아직 내 기록이 없어요</span></div>';
    const set = E(`<div class="set"><label>이름 <input id="rn" maxlength="12" autocomplete="off" spellcheck="false" placeholder="랭킹에 남길 이름"></label><label>주행 보조 <select id="ra">${[...Object.keys(PRESET), 'custom'].filter(k => k !== 'custom' || tier() === 'custom').map(k => `<option value="${k}" ${k === tier() ? 'selected' : ''}>${tierName(k)}</option>`).join('')}</select></label><label>고스트 <select id="rg"><option value="none">없음</option></select></label><button class="start" id="go">타임어택 시작</button><p class="er" role="alert"></p></div>`);
    const name = set.querySelector('#rn'), as = set.querySelector('#ra'), gs = set.querySelector('#rg'); name.value = O.rname; name.oninput = () => { O.rname = name.value; H.save(); }; name.onkeydown = e => { if (e.key === 'Enter') start(); };
    as.onchange = () => { O.assist = as.value; if (O.assist !== 'custom') O.aids = { ...PRESET[O.assist][1] }; H.save(); H.menu.draw(); pick = 'auto'; load(); };
    const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; gs.append(o); }; if (local) opt('mine', `내 기록 ${fmt(local.r.t)}`); if (data) for (const r of rows) opt(String(r.rank), `${r.rank}위 ${r.name} ${fmt(r.time)}`); gs.value = cur; gs.onchange = () => { pick = gs.value; draw(); };
    set.querySelector('.er').textContent = err; set.querySelector('#go').onclick = start; ft.append(my, set);
    function start() {
      O.rname = O.rname.trim(); H.save(); if (!O.rname) { err = '랭킹에 남길 이름을 먼저 적어 주세요.'; draw(); return rk.querySelector('#rn').focus(); }
      err = ''; const t = track, cfg = { track: t, tier: tier(), rival: null }; O.ghost = cur !== 'none';
      const target = rows.find(r => r.rank === +cur); H.start(cfg);
      if (target && data) api(`/api/ghost?track=${t}&tier=${target.tier}&id=${target.id}`).then(g => { if (H.session() === cfg) H.chase(g); }).catch(() => { });
    }
    if (id) { const f = rk.querySelector('#' + id); f?.focus({ preventScroll: true }); if (sel != null) f?.setSelectionRange(sel, sel); }
  }
  show(); drawHome();
  return {
    go, get view() { return view; },
    // 타임어택에서 유효한 랩을 끝낼 때마다 불림. 개인 최고를 넘으면 서버에 올림
    lap(cfg, rec, say) {
      if (!rec) return; const s = ls.get(sentKey(cfg.track, cfg.tier)); if (s && rec.t >= s) return;
      if (!apiBase()) return say(`새 기록 ${fmt(rec.t)}, 이 기기에 저장했어요`);
      upload(cfg.track, cfg.tier, rec).then(d => say(`새 기록 ${fmt(rec.t)}, 글로벌 ${d.all?.rank ?? d.mine?.rank}위`)).catch(() => say(`새 기록 ${fmt(rec.t)}. 서버 연결이 안 돼 나중에 올려요`));
    }
  };
}
