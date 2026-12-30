import { p2pSocket } from './p2p.js';
// 방 서버와의 연결: 입장, 재접속, 시계 맞추기, 주행 데이터 송수신
const ERR = { taken: '이미 쓰는 번호예요. 다시 시도해 주세요.', none: '그 번호의 방이 없어요. 번호를 다시 확인해 주세요.', full: '방이 가득 찼어요.', kick: '방장이 방에서 내보냈어요.', bad: '입장하지 못했어요. 새로고침한 뒤 다시 시도해 주세요.', moved: '다른 탭에서 같은 방에 들어가서 이 탭의 연결을 끊었어요.', lost: '방과 연결이 끊겼어요. 다시 들어와 주세요.', server: '방에 연결하지 못했어요. 잠시 뒤 다시 해 보고, 학교나 회사 인터넷이면 다른 인터넷으로 바꿔 보세요.', closed: '방장이 방을 닫았어요.' };
const HZ = 20;
// 방 서버(Cloudflare Worker)가 있으면 그쪽을 씀. GitHub Pages에서도 쓰려면 wss://... 주소를 여기에 넣음
const ROOM_URL = 'wss://f1-monza.kxjihn.workers.dev';
const base = () => globalThis.F1_ROOM_URL || (location.hostname.endsWith('.github.io') ? ROOM_URL : location.protocol.startsWith('http') ? location.origin.replace(/^http/, 'ws') : '');
export function makeConn(on) {
  let ws = null, room = null, me = 0, cfg = null, off = 0, best = 1e9, hi = null, tries = 0, tm = 0, pt = 0, live = false, sentT = -1, n = 0, rtt = 0;
  let tok; try { tok = sessionStorage.getItem('f1tok'); } catch { } if (!tok) { tok = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); try { sessionStorage.setItem('f1tok', tok); } catch { } }
  const send = o => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); }, clock = () => performance.now() + off, ping = () => send({ t: 'ping', c: performance.now() });
  function end(k) { clearInterval(pt); clearTimeout(tm); const w = ws; ws = null; try { w?.close(); } catch { } const was = room; room = cfg = null; me = 0; live = false; on.end(k ? ERR[k] || ERR.server : '', !!was); }
  function open() {
    // 방 서버가 없으면 브라우저끼리 직접 연결(p2p.js)
    const u = base(); let w; try { w = u ? new WebSocket(`${u}/room/${hi.code}`) : p2pSocket(hi.code, hi.make, !!room); } catch { return end('server'); } ws = w; w.binaryType = 'arraybuffer'; best = 1e9;
    w.onopen = () => { w.send(JSON.stringify({ t: 'hi', tok, name: hi.name, drv: hi.drv, alt: hi.alt, make: hi.make && !room })); };
    w.onmessage = e => {
      if (w !== ws) return; if (typeof e.data !== 'string') return on.data(e.data); let d; try { d = JSON.parse(e.data); } catch { return; }
      if (d.t === 'pong') { const now = performance.now(), r = now - d.c; rtt = rtt ? rtt * .8 + r * .2 : r; best += 1.5; if (r < best) { best = r; off = d.s + r / 2 - now; } } // 왕복이 가장 짧은 응답으로 서버 시계를 맞춤
      else if (d.t === 'you') { me = d.id; tries = 0; live = true; off = d.now - performance.now(); clearInterval(pt); for (let i = 0; i < 6; i++) setTimeout(ping, i * 150); pt = setInterval(ping, 3000); }
      else if (d.t === 'room') { room = d; if (d.phase !== 'race') cfg = null; on.room(d, me); }
      else if (d.t === 'start') { if (d.back && cfg) return; if (d.back) return send({ t: 'quit' }); cfg = d.cfg; sentT = -1; on.start(cfg); }
      else if (d.t === 'no') { if (d.m === 'taken' && hi.make && tries++ < 5) { w.onclose = null; w.close(); hi.code = newCode(); return open(); } if (d.m === 'none' && live) d.m = 'lost'; end(d.m); }
    };
    w.onclose = e => { if (w !== ws) return; if (e.code === 4000) return end('moved'); if (!room) return end('server'); if (++tries > 9) return end('lost'); clearInterval(pt); on.link?.(false); tm = setTimeout(open, Math.min(4000, 300 * 1.6 ** tries)); };
  }
  const newCode = () => String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
  return {
    join(o) { if (ws) return; hi = { ...o, code: o.code || newCode() }; tries = 0; open(); }, leave() { send({ t: 'bye' }); end(); }, send, clock,
    get room() { return room; }, get me() { return me; }, get cfg() { return cfg; }, get host() { return room && room.host === me; }, get rtt() { return rtt; }, get up() { return ws?.readyState === 1; },
    time: () => cfg ? (clock() - cfg.at) / 1000 : 0, // 출발 신호 시작을 0초로 하는 공통 시계
    drive(S) { if (!cfg || ws?.readyState !== 1 || S.t - sentT < 1 / HZ || ws.bufferedAmount > 20000) return; sentT = S.t; ws.send(S.net.pack(n++ % 2 === 0)); } // 내 차는 초당 20번, AI는 10번
  };
}
