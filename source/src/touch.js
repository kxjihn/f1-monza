// 휴대폰·태블릿: 터치 조작, 기울기 조향, 작은 화면 배치
import { TYRES } from './car.js';
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
// 안내 문구의 키보드 설명을 버튼 설명으로 바꿈
export const tt = s => !TOUCH ? s : String(s).replace('F를 누르세요', 'DRS 버튼을 누르세요').replace('P로 피트에서', '피트 버튼을 눌러 피트에서').replace(/P로 /g, '피트 버튼으로 ');
const key = (code, on = true) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
// ---------- 기울기 ----------
let tilt = null, listening = false;
function onTilt(e) {
  if (e.beta == null || e.gamma == null) return;
  const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, x = Math.cos(b) * Math.sin(g), y = -Math.sin(b); // 기기 좌표에서 아래 방향
  const a = ((screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360, side = a === 90 ? -y : a === 270 ? y : a === 180 ? -x : x;
  const deg = Math.asin(Math.max(-1, Math.min(1, side))) * 180 / Math.PI, d = Math.max(0, Math.abs(deg) - 2.5);
  tilt = Math.sign(deg) * Math.min(1, d / 24);
}
export async function askTilt() { // iOS는 사용자가 누른 순간에만 허락을 물을 수 있음
  if (listening || !window.DeviceOrientationEvent) return;
  try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return; } catch { return; }
  listening = true; addEventListener('deviceorientation', onTilt);
}
export function enterFull() { // 전체 화면과 가로 고정 (안 되는 기기는 그냥 넘어감)
  const d = document.documentElement; if (!TOUCH || document.fullscreenElement || !d.requestFullscreen) return;
  d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => { });
}
const CSS = `
html.touch,html.touch body{touch-action:none;overscroll-behavior:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%}
html.touch kbd,html.touch .keys,html.touch #ps .h small{display:none}
html.touch #menu .pn,html.touch #lob .pn{touch-action:pan-y;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
html.touch #menu .pn{width:min(540px,66vw);padding:12px 40px 12px max(16px,env(safe-area-inset-left))}
html.touch #menu h1{font-size:34px}html.touch #menu .sub{margin:2px 0 8px;font-size:13px}
html.touch #menu .row,html.touch .mod .row,html.touch #lob .row{grid-template-columns:70px 1fr;gap:8px;padding:4px 0}
html.touch .row>span{font-size:13px}html.touch .op button{padding:8px 10px;font-size:13px}
html.touch #menu .act{bottom:-12px;padding:8px 0 12px;gap:8px}html.touch .go{padding:12px 20px;font-size:16px}html.touch .gh{padding:11px 12px;font-size:13px}
html.touch .ad>p{margin-left:78px}html.touch #menu .cr{font-size:11px}
html.touch #lob .pn{padding:12px 40px 12px max(16px,env(safe-area-inset-left));width:min(600px,90vw)}html.touch #lob .no b{font-size:48px}html.touch #lob h1{font-size:22px}html.touch #lob .act{bottom:-12px;margin-bottom:-12px;padding:8px 0 12px}
html.touch .mod>div{padding:16px 18px;max-height:94dvh;touch-action:pan-y}html.touch .mod h2{font-size:20px;margin-bottom:8px}html.touch .mod .big{font-size:15px}html.touch .mod table{font-size:13px}html.touch .mod .act{position:sticky;bottom:-16px;background:#0f1218;padding:10px 0;margin-top:10px}
@media(orientation:portrait){html.touch #menu .pn{width:100%;padding-right:16px;background:linear-gradient(180deg,rgba(6,8,12,.55),rgba(6,8,12,.94) 30%);padding-top:22vh}html.touch #lob .pn{width:100%;padding-right:16px}}
/* 주행 화면 */
html.touch #hud{left:env(safe-area-inset-left);right:env(safe-area-inset-right)}
html.touch #tw{left:8px;top:6px;width:132px}html.touch #tw ol{display:none}html.touch #tw .hd{font-size:16px;padding:5px 9px;border:0}
html.touch #wx{left:8px;top:40px;font-size:11px;padding:3px 8px;gap:6px}html.touch #wx b{font-size:12px}html.touch #tl{left:8px;top:66px;font-size:11px;padding:3px 8px;gap:1px}html.touch #tl b,html.touch #tl strong{font-size:12px}
html.touch #mp{left:8px;right:auto;top:66px;width:82px;height:91px}
html.touch #ty{left:8px;top:162px;bottom:auto;width:212px;transform:scale(.55);transform-origin:0 0;padding:9px 12px}html.touch #ty .gu{display:none}
html.touch #tm{right:8px;top:6px;min-width:128px;padding:5px 9px}html.touch #tm .c{font-size:22px}html.touch #tm dl{font-size:12px;margin-top:2px;gap:0 8px}html.touch #tm dt{font-size:10px}html.touch #tm dl dt:nth-of-type(3),html.touch #tm dl dd:nth-of-type(3),html.touch #tm .se{display:none}
html.touch #co{left:50%;top:4px;transform:translateX(-50%) scale(.64);transform-origin:50% 0}
html.touch #cl,html.touch #dr,html.touch #dbg{display:none!important}
html.touch #sp{bottom:max(6px,env(safe-area-inset-bottom));padding:6px 10px;gap:8px}html.touch #sp .g{font-size:38px;width:26px}html.touch #sp .v{font-size:32px;width:62px}html.touch #sp .v+small{font-size:10px;margin-left:-8px}html.touch #sp .rv{margin-bottom:4px;gap:2px}html.touch #sp .rv i{width:5px;height:5px}html.touch #sp .rp,html.touch #sp .pe,html.touch #sp .ba{display:none}
html.touch #ga{display:grid;grid-template-columns:52px 52px;left:146px;right:auto;top:6px;bottom:auto;width:auto;gap:3px}html.touch #ga div{padding:2px 0}html.touch #ga small{font-size:9px}html.touch #ga b{font-size:14px}
html.touch #ms{top:104px;width:min(360px,50vw);gap:4px}html.touch #ms div{font-size:13px;padding:5px 10px}
html.touch #rd{left:50%;top:auto;bottom:62px;width:min(250px,36vw);margin-left:calc(min(250px,36vw)/-2);padding:5px 9px;font-size:12px}html.touch #rd p{font-size:12px;line-height:1.3}
html.touch #ps,html.touch #menu .bn{display:none}
html.touch #lt{transform:translateX(-50%) scale(.6);top:18%}html.touch #stp{font-size:52px}html.touch #fg{top:80px;font-size:12px;padding:5px 10px}html.touch #ba{bottom:52px;font-size:13px}
html.touch #sk{right:12px;bottom:12px;font-size:12px}html.touch #nst{top:40px;font-size:12px}
/* 터치 버튼 */
#tc{position:fixed;inset:0;z-index:8;pointer-events:none;user-select:none;-webkit-user-select:none}
#tc button,#tc .pad{pointer-events:auto;touch-action:none;position:absolute;display:grid;place-items:center;border-radius:14px;background:rgba(10,12,16,.46);border:2px solid rgba(255,255,255,.28);color:#fff;font-weight:700;font-size:14px;line-height:1.1;text-align:center}
#tc button.on{background:rgba(243,245,248,.9);color:#0a0c10}
#tc .st{bottom:max(12px,env(safe-area-inset-bottom));width:min(92px,12.5vw);height:min(100px,26vh);font-size:30px}
#tc .l{left:max(12px,env(safe-area-inset-left))}#tc .r{left:calc(max(12px,env(safe-area-inset-left)) + min(92px,12.5vw) + 10px)}
#tc .pad{left:max(12px,env(safe-area-inset-left));bottom:max(12px,env(safe-area-inset-bottom));width:min(240px,30vw);height:min(110px,28vh);overflow:hidden}
#tc .pad i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px;border-radius:50%;background:rgba(243,245,248,.85)}#tc .pad span{color:#cfd5de;font-size:12px;align-self:end;padding-bottom:6px}
#tc .th,#tc .bk{bottom:max(12px,env(safe-area-inset-bottom));width:min(88px,11.5vw)}
#tc .th{right:max(12px,env(safe-area-inset-right));height:min(140px,36vh);border-color:rgba(56,208,106,.75)}
#tc .bk{right:calc(max(12px,env(safe-area-inset-right)) + min(88px,11.5vw) + 10px);height:min(112px,30vh);border-color:rgba(255,80,80,.75)}
#tc .dr,#tc .bo{bottom:calc(max(12px,env(safe-area-inset-bottom)) + min(140px,36vh) + 8px);width:min(88px,11.5vw);height:min(48px,12vh)}
#tc .dr{right:max(12px,env(safe-area-inset-right))}#tc .bo{right:calc(max(12px,env(safe-area-inset-right)) + min(88px,11.5vw) + 10px)}
#tc .dr.can{background:#0b7a3b;border-color:#38d06a}#tc .dr.on{background:#38d06a;color:#06210f}
#tc .u{width:48px;height:36px;border-radius:8px;font-size:12px}
#tc .u1{right:calc(max(8px,env(safe-area-inset-right)) + 54px);top:78px}#tc .u2{right:max(8px,env(safe-area-inset-right));top:78px}#tc .u3{right:calc(max(8px,env(safe-area-inset-right)) + 54px);top:120px}#tc .u4{right:max(8px,env(safe-area-inset-right));top:120px}#tc .u5{right:calc(max(8px,env(safe-area-inset-right)) + 108px);top:78px}
#tc .u4 i{width:13px;height:13px;border-radius:50%;border:3.5px solid;display:inline-block}#tc .u4{grid-auto-flow:column;gap:5px;justify-content:center}
#tc.auto .th{display:none}#tc.auto .bk{right:max(12px,env(safe-area-inset-right));width:min(120px,16vw);height:min(140px,36vh)}#tc.auto .bo{right:calc(max(12px,env(safe-area-inset-right)) + min(120px,16vw) + 10px);bottom:max(12px,env(safe-area-inset-bottom))}
#rot{position:fixed;inset:0;z-index:40;background:#05070a;display:grid;place-content:center;gap:10px;text-align:center;font-size:18px;font-weight:700;padding:24px}#rot small{font-size:13px;font-weight:500;color:#a3abb8}`;
export function makeTouch(ui, O, wake) {
  if (!TOUCH) return null;
  document.documentElement.classList.add('touch'); document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const el = document.createElement('div'); el.id = 'tc'; el.className = 'hide'; ui.append(el);
  const rot = Object.assign(document.createElement('div'), { id: 'rot', className: 'hide', innerHTML: '휴대폰을 가로로 돌려 주세요<small>회전 잠금이 켜져 있으면 꺼 주세요.</small>' }); ui.append(rot);
  const held = new Set(); let slide = 0, lockS = null, wl = null, wlOn = false, playing = false;
  const btn = (cls, label, aria) => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.setAttribute('aria-label', aria || label); el.append(b); return b; };
  const hold = (b, code) => { let id = null; const up = e => { if (e && e.pointerId !== id) return; if (id == null) return; id = null; held.delete(up); b.classList.remove('on'); key(code, false); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); wake(); id = e.pointerId; held.add(up); try { b.setPointerCapture(id); } catch { } b.classList.add('on'); key(code); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up); };
  const tap = (b, code) => b.addEventListener('pointerdown', e => { e.preventDefault(); wake(); key(code); key(code, false); });
  const L = btn('st l', '◀', '왼쪽'), R = btn('st r', '▶', '오른쪽'); hold(L, 'ArrowLeft'); hold(R, 'ArrowRight');
  const pad = document.createElement('div'); pad.className = 'pad'; pad.innerHTML = '<i></i><span>좌우로 밀어서 조향</span>'; el.append(pad); const knob = pad.firstChild;
  let pid = null, x0 = 0; const padUp = e => { if (e && e.pointerId !== pid) return; pid = null; slide = 0; knob.style.transform = ''; held.delete(padUp); };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); wake(); pid = e.pointerId; x0 = e.clientX; held.add(padUp); try { pad.setPointerCapture(pid); } catch { } });
  pad.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const d = Math.max(-64, Math.min(64, e.clientX - x0)); slide = Math.abs(d) < 5 ? 0 : d / 64; knob.style.transform = `translateX(${d}px)`; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, padUp);
  hold(btn('th', '가속'), 'ArrowUp'); hold(btn('bk', '브레이크'), 'ArrowDown'); hold(btn('bo', '부스트'), 'Space');
  const drs = btn('dr', 'DRS'); tap(drs, 'KeyF');
  tap(btn('u u1', '시점'), 'KeyV'); tap(btn('u u2', 'Ⅱ', '일시정지'), 'Escape'); const pit = btn('u u3', '피트', '피트인 예약'), tyre = btn('u u4', '타이어', '교체할 타이어'); tap(pit, 'KeyP'); tap(tyre, 'KeyN'); let comp = ''; tap(btn('u u5', '복귀', '트랙으로 복귀'), 'KeyR');
  const release = () => [...held].forEach(f => f());
  el.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', release); document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); wl = null; wlOn = false; } });
  return {
    // 현재 아날로그 조향 값. 버튼 방식이면 null (키 입력을 그대로 씀)
    get steer() { return O.steer === 'slide' ? slide : O.steer === 'tilt' && tilt != null ? tilt : null; },
    update(state, paused, P) {
      const portrait = innerHeight > innerWidth, driving = state === 'race' || state === 'intro';
      rot.classList.toggle('hide', !(portrait && driving));
      if (portrait && state === 'race' && !paused && lockS !== 'p') { lockS = 'p'; key('Escape'); } if (!portrait) lockS = null;
      const vis = state === 'race' && !paused && !portrait && !document.querySelector('.mod');
      if (!vis && playing) release(); playing = vis; el.classList.toggle('hide', !vis);
      if (driving && !wlOn && navigator.wakeLock) { wlOn = true; navigator.wakeLock.request('screen').then(w => { wl = w; }).catch(() => { }); } else if (!driving && wlOn) { wl?.release().catch(() => { }); wl = null; wlOn = false; }
      if (!vis) return;
      const mode = O.steer === 'tilt' && tilt != null ? 'tilt' : O.steer === 'slide' ? 'slide' : 'btn';
      L.classList.toggle('hide', mode !== 'btn'); R.classList.toggle('hide', mode !== 'btn'); pad.classList.toggle('hide', mode !== 'slide'); el.classList.toggle('auto', !!O.autoThr);
      pit.classList.toggle('on', !!P.pitReq); const nc = P.nextComp || P.comp; if (nc !== comp) { comp = nc; tyre.innerHTML = `<i style="border-color:${TYRES[nc].c}"></i>${nc}`; }
      const k = document.getElementById('dr')?.dataset.k; drs.classList.toggle('can', k === 'can'); drs.classList.toggle('on', k === 'on');
    }
  };
}
