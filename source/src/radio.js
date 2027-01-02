// 레이스 엔지니어 무전: 상태를 보고 할 말을 골라 자막과 음성(브라우저 한국어 음성)으로 전달. J로 음성 켜고 끔
import { TYRES } from './car.js';
import { plan } from './strategy.js';
const mx = a => Math.max(...a), sec = t => t.toFixed(1) + '초', W4 = ['왼쪽 앞', '오른쪽 앞', '왼쪽 뒤', '오른쪽 뒤'];
const jong = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 ? c % 28 : 0; }, iga = w => w + (jong(w) ? '이' : '가'), eul = w => w + (jong(w) ? '을' : '를'), ro = w => w + (jong(w) && jong(w) !== 8 ? '으로' : '로');
export function makeRadio(ui, T, au) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: `#rd{left:246px;top:70px;width:330px;background:var(--bg);border-radius:6px;padding:9px 14px 11px;opacity:0;transform:translateY(-6px);transition:opacity .16s,transform .16s}#rd.on{opacity:1;transform:none}#rd small{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:var(--mut)}#rd p{font-size:17px;font-weight:600;line-height:1.4;margin-top:4px;word-break:keep-all}#rd u{display:flex;gap:2px;align-items:center;height:10px}#rd u i{width:2px;height:100%;background:var(--g);transform:scaleY(.25)}#rd.on u i{animation:rd .5s infinite alternate ease-in-out}#rd u i:nth-child(2){animation-delay:-.2s!important}#rd u i:nth-child(3){animation-delay:-.35s!important}#rd.hi u i{background:var(--y)}@keyframes rd{to{transform:scaleY(1)}}@media(prefers-reduced-motion:reduce){#rd.on u i{animation:none;transform:scaleY(.7)}}` }));
  const hud = ui.querySelector('#hud'), h = Object.assign(document.createElement('div'), { id: 'rd', innerHTML: '<small><u><i></i><i></i><i></i></u><span>엔지니어</span></small><p></p>' }), out = h.lastChild; h.setAttribute('role', 'status'); hud.append(h);
  const sy = window.speechSynthesis; let voice = true, vo = null, S = null, q = [], M = {}, end = 0, from = 0, now0 = null, cur = 0, beat = 0, talking = false, log = []; try { voice = localStorage.getItem('f1radio') !== '0'; } catch { }
  const pick = () => { const v = sy?.getVoices().filter(v => /^ko/i.test(v.lang)) || []; vo = v.find(v => /natural|online/i.test(v.name)) || v.find(v => /google/i.test(v.name)) || v[0] || null; }; if (sy) { pick(); sy.addEventListener?.('voiceschanged', pick); }
  const hush = () => { if (talking) { sy.cancel(); talking = false; } }, muted = () => !voice || au?.muted;
  setInterval(() => { if (talking && (performance.now() - beat > 600 || muted())) hush(); }, 250); // 일시정지나 메뉴로 나가면 말을 멈춤
  addEventListener('keydown', e => { if (e.code !== 'KeyJ' || e.repeat || !S || h.parentNode.classList.contains('hide') || document.querySelector('.mod')) return; voice = !voice; try { localStorage.setItem('f1radio', voice ? '1' : '0'); } catch { } if (!voice) hush(); q = []; show(voice ? '무전 음성을 켰어요.' : '무전 음성을 껐어요. 자막은 계속 나와요.', 1, performance.now()); });
  // 표시 시간: 글자 수에 맞추고, 급한 말은 짧게. 음성이 아직 끝나지 않았으면 조금 더 보여 줌
  const durOf = (t, pr) => pr > 2 ? Math.min(6000, Math.max(1900, 900 + t.length * 82)) : Math.min(7500, Math.max(2300, 1100 + t.length * 98));
  function show(t, pr, now) {
    out.textContent = t; h.className = 'on' + (pr > 2 ? ' hi' : ''); cur = pr; from = now; end = now + durOf(t, pr); log.push(t); if (log.length > 60) log.shift(); if (muted()) return; au?.beep?.(1250, .07, .05);
    if (sy && vo) { sy.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = vo; u.lang = vo.lang; u.rate = pr > 2 ? 1.28 : 1.18; u.pitch = .92; u.onend = u.onerror = () => { if (M.u === u) talking = false; }; M.u = u; talking = true; sy.speak(u); }
  }
  const LIVE = { atk: 2.5, acc: 4, def: 4, drs: 4, rep: 6 }; // 금방 틀린 말이 되는 무전의 유효 시간(초)
  // pr: 3 급함, 2 중요, 1 참고. key가 같은 말은 cd초 안에 되풀이하지 않음
  const say = (key, t, pr = 1, cd = 1e9) => { if (S.t - (M.at[key] ?? -1e9) < cd) return; M.at[key] = S.t; q = q.filter(m => m.key !== key); q.push({ key, t, pr, t0: S.t, x: S.t + (LIVE[key] || (pr > 2 ? 6 : pr > 1 ? 9 : 7)) }); };
  function watch() {
    const P = S.player, race = S.opt.mode === 'race', el = S.t - S.t0, p = plan(S), w = mx(P.wear), i = P.pos - 1, a = race && S.order[i - 1], b = race && S.order[i + 1], live = c => c && !c.out && !c.gone && !c.pit && !c.fin; if (P.fin) { say('fin', P.pos === 1 ? '우승이에요! 정말 잘했어요!' : P.pos < 4 ? `P${P.pos}, 포디움이에요! 잘했어요.` : `P${P.pos}로 끝났어요. 수고했어요.`, 3); return; }
    if (P.stops !== M.st) { M.st = P.stops; M.wl = 0; for (const k of ['cold', 'hot', 'wrong', 'now']) delete M.at[k]; } const inP = !!P.pit; if (M.pit && !inP) { say('out' + P.stops, race ? `트랙 합류, 현재 P${P.pos}예요.${live(a) ? ` 앞차 ${a.name}, ${sec(P.int)}.` : ''}` : '트랙에 합류했어요. 타이어부터 데우세요.', 2); } M.pit = inP;
    if (P.pitReq !== M.rq) { M.rq = P.pitReq; if (P.pitReq && !inP) { q = q.filter(m => m.key !== 'now'); say('box', `박스, 박스. ${eul(TYRES[P.nextComp || p.rec].ko)} 준비할게요.`, 3, 4); } } if (inP) return;
    if (P.flat) say('flat' + P.stops, p.can ? '펑크예요. 천천히 피트로 들어와요.' : '펑크예요. 천천히 결승선까지 가요.', 4);
    if (P.fwOff && !P.pitReq) say('wing' + P.stops, p.can ? '앞날개가 떨어졌어요. 피트로 들어와서 교체해요.' : '앞날개가 떨어졌어요. 코너에서 조심하고 끝까지 가요.', 3);
    const n = p.n; if (n) { const k = n.r > 0 ? '비가 올' : '비가 그칠', id = 'wx' + n.t.toFixed(0); if (p.eta < 40 && p.eta > 0) say(id + 'b', `40초쯤 뒤에 ${k} 거예요. ${n.r > 0 ? (p.can ? `${eul(TYRES.I.ko)} 준비할게요.` : '조심해서 마무리해요.') : '노면이 마를 때까지는 기다려요.'}`, 2); else if (p.eta < 100 && p.eta > 55) say(id + 'a', `레이더를 보니 2분 안에 ${k} 것 같아요.`, 1); }
    if (p.wrong && p.can && !P.pitReq) say('wrong', p.wet ? `노면이 너무 젖었어요. 박스, ${ro(TYRES.I.ko)} 바꿔요.` : '노면이 말랐어요. 박스, 슬릭 타이어로 바꿔요.', 3, 60);
    const lv = w > .78 ? 3 : w > .6 ? 2 : w > .4 ? 1 : 0; if (lv > (M.wl || 0)) { M.wl = lv; if (!P.pitReq) { const wi = W4[P.wear.indexOf(w)], l = Math.round((1 - w) * 100); say('wear', lv === 3 ? `타이어가 ${l}%밖에 안 남았어요. ${p.can ? '이번 랩에 들어와요.' : '끝까지 버텨요.'}` : `타이어는 ${l}% 남았고, ${wi}이 가장 많이 닳았어요.`.replace('뒤이', '뒤가'), lv > 2 ? 3 : 2, 0); } }
    if (race && p.now && !p.wrong && !P.fwOff && !P.pitReq && lv < 3) say('now', p.must ? `다른 타이어로 한 번 바꿔야 해요. 이번 랩에 들어와요. 손실은 ${Math.round(p.loss)}초쯤이에요.` : `이번 랩이 좋아요. 박스, 합류하면 P${p.pos} 정도예요.`, 2, 70);
    const ts = P.tstate == null ? 0 : Array.isArray(P.tstate) || ArrayBuffer.isView(P.tstate) ? (Math.max(...P.tstate) > 0 ? 1 : Math.min(...P.tstate) < 0 ? -1 : 0) : P.tstate; M.tc = ts === M.ts ? (M.tc || 0) + 1 : 0; M.ts = ts; if (ts && M.tc > 16 && el > 15) say(ts > 0 ? 'hot' : 'cold', ts > 0 ? '타이어가 과열됐어요. 코너에서 조금만 아껴요.' : '타이어가 차가워요. 브레이크를 조금 일찍 밟아요.', 2, 75);
    if (!race || el < 12) { if (el > 6 && race && S.mustStop) say('must', '맑은 날이라 다른 종류 타이어로 한 번은 바꿔야 해요.', 1); return; }
    const near = S.cars.find(c => c !== P && c.tac && c.tac.go && c.tac.o === P && c.tac.d < 22 && c.tac.d > 0); if (near) say('atk', `${iga(near.name)} ${near.tac.side > 0 ? '오른쪽' : '왼쪽'}으로 와요!`, 3, 18);
    if (S.cars.some(c => c !== P && !c.gone && (c.loose > 1.2 || c.flip || c.out) && (d => d > 60 && d < 600)((c.dist - P.dist + T.L * 1.5) % T.L - T.L / 2))) say('acc', '앞에 사고가 났어요. 속도를 줄여요.', 3, 30);
    if (P.lap && S.laps - P.lap === 1) say('last', `마지막 랩이에요. 현재 P${P.pos}.${live(a) && P.int < 3 ? ` 앞차와 ${sec(P.int)}, 해볼 만해요.` : ''}`, 2);
    if (live(a) && P.int < 1 && P.int > .1) { M.cl = (M.cl || 0) + 1; if (M.cl > 6) say('drs', `앞차 ${a.name}, ${sec(P.int)}. ${S.wet < .25 && P.dist > T.L ? 'DRS 범위예요.' : '뒤에 붙어서 슬립스트림을 써요.'}`, 2, 45); } else M.cl = 0;
    if (live(b) && b.int < .8 && b.int > .1) { M.bh = (M.bh || 0) + 1; if (M.bh > 8) say('def', `뒤차 ${iga(b.name)} ${sec(b.int)}까지 붙었어요. 안쪽을 지켜요.`, 2, 45); } else M.bh = 0;
    // 랩마다 한 번 정기 보고
    if (P.lap > 0 && P.s > S.T.L * .22 && P.s < S.T.L * .22 + 450 && M.rep !== P.lap && S.laps - P.lap > 1) { M.rep = P.lap; const g = `P${P.pos}. ${live(a) ? `앞차 ${a.name}, ${sec(P.int)}. ` : ''}${live(b) ? `뒤차 ${b.name}, ${sec(b.int)}.` : ''}`; say('rep', P.lap % 2 ? g : `타이어 ${Math.round((1 - w) * 100)}% 남았어요. ${p.need && !p.now ? `${p.lap}랩에 피트인해요.` : p.need ? '' : '끝까지 갈 수 있어요.'}`, 1, 0); }
  }
  return {
    get log() { return log; }, say(t, pr = 2) { if (S) say('x' + t, t, pr, 5); },
    update(s, now) {
      beat = performance.now(); if (s !== S) { S = s; q = []; M = { at: {}, st: s.player.stops, rq: s.player.pitReq, pit: !!s.player.pit }; h.className = ''; end = from = 0; now0 = null; hush(); }
      if (!S.t0 || S.state === 'grid' || S.state === 'lights') return; if (S.t - (M.w || 0) >= .15) { M.w = S.t; watch(); }
      const busy = now < end || talking && now < end + 2500; if (!busy && h.className) h.className = ''; q = q.filter(m => m.x > S.t); if (!q.length) return;
      q.sort((a, b) => b.pr - a.pr || a.x - b.x); const m = q[0], P = S.player, k = Math.abs(T.at(T.rk, P.s + 40));
      if (busy) { // 급한 말만 끼어듦. 끊긴 중요한 말은 절반도 못 읽었으면 다시 줄 세움
        if (m.pr < 3 || cur > 2 && !(LIVE[m.key] && now - from > 1500) || now - from < 600) return; const c = now0; if (c && c.pr === 2 && !LIVE[c.key] && now - from < (end - from) * .5) q.push({ ...c, x: S.t + 8 });
      } else if (m.pr < 3 && now < end + (m.pr > 1 ? 400 : 2500)) return;
      if (m.pr === 2 && S.t - m.t0 < 3 && (P.brk > .5 || k > .008) || m.pr < 2 && (k > .005 || P.brk > .2)) return; // 제동·코너 중에는 급한 말만
      q.splice(q.indexOf(m), 1); now0 = m; show(m.t, m.pr, now);
    }
  };
}
