// 서버 없이 방 만들기: 방장의 브라우저가 방(server/room.js)을 돌리고, 친구들은 WebRTC로 방장에게 직접 연결함.
// 공개 PeerJS 서버는 방 번호로 서로를 찾을 때만 씀. net.js가 WebSocket처럼 쓸 수 있는 객체를 돌려줌
import { Peer } from 'peerjs';
import { Room } from '../server/room.js';
const PREFIX = 'f1monza-kxjihn-', WAIT = 15000, SILENT = 20000;
export function p2pSocket(code, make, rejoin) {
  let peer = null, conn = null, room = null, timer = 0, iv = 0, done = false;
  const peers = new Map(); // conn -> 마지막으로 메시지를 받은 시각
  const s = { readyState: 0, onopen: null, onmessage: null, onclose: null, get bufferedAmount() { return conn?.dataChannel?.bufferedAmount || 0; } };
  const emit = d => { if (!done) s.onmessage?.({ data: d }); };
  const no = m => emit(JSON.stringify({ t: 'no', m }));
  const open = () => { clearTimeout(timer); s.readyState = 1; s.onopen?.(); };
  const fail = () => { if (done) return; const f = s.onclose; quit(); f?.({ code: 1006 }); };
  function quit() {
    if (done) return; done = true; s.readyState = 3; clearTimeout(timer); clearInterval(iv); removeEventListener('pagehide', quit);
    const p = peer; if (!p) return;
    if (make && peers.size) { for (const c of peers.keys()) try { c.send(JSON.stringify({ t: 'no', m: 'closed' })); } catch { } setTimeout(() => p.destroy(), 400); } else p.destroy();
  }
  s.close = quit; addEventListener('pagehide', quit);
  const handle = (st, ws, d) => { // server/node.js와 같은 순서: 첫 메시지는 입장 인사
    if (!st.m) { let j; try { j = typeof d === 'string' && JSON.parse(d); } catch { } if (j?.t !== 'hi') return ws.close(); st.m = room.join(ws, j); return; }
    if (typeof d === 'string') room.text(st.m, d); else room.bin(st.m, d);
  };
  timer = setTimeout(fail, WAIT);
  const opts = globalThis.F1_PEER || {};
  if (make) {
    peer = new Peer(PREFIX + code, opts);
    const st = { m: null };
    const local = { // 방장 자신의 연결
      send(d) { const v = typeof d === 'string' ? d : d.slice().buffer; queueMicrotask(() => emit(v)); }, close() { }
    };
    s.send = d => { const v = typeof d === 'string' ? d : new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0)); queueMicrotask(() => { if (!done) handle(st, local, v); }); };
    peer.on('open', () => {
      if (room) return; room = new Room(code);
      iv = setInterval(() => { const t = Date.now(); for (const [c, at] of peers) if (t - at > SILENT) c.close(); room.sweep(); }, 5000);
      open();
    });
    peer.on('connection', c => {
      const gst = { m: null }, ws = {
        send(d) { if (c.open) c.send(d); },
        close(k) { if (k === 4000 && c.open) c.send(JSON.stringify({ t: 'no', m: 'moved' })); setTimeout(() => c.close(), 500); }
      };
      const bye = () => { if (!peers.delete(c) || done) return; if (gst.m) room.leave(gst.m, ws); };
      c.on('open', () => peers.set(c, Date.now()));
      c.on('data', d => { if (done || !room) return; peers.set(c, Date.now()); if (typeof d === 'string' ? d.length > 4096 : d.byteLength > 8192) return; handle(gst, ws, d); });
      c.on('close', bye); c.on('error', bye);
      c.on('iceStateChanged', x => { if (x === 'failed' || x === 'closed') bye(); });
    });
    peer.on('disconnected', () => setTimeout(() => { if (!done && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 1000));
    peer.on('error', e => { if (room) return; if (e.type === 'unavailable-id') { clearTimeout(timer); no('taken'); } else fail(); });
  } else {
    peer = new Peer(opts);
    s.send = d => { if (conn?.open) conn.send(d); };
    peer.on('open', () => {
      if (conn) return; conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'raw' });
      conn.on('open', open); conn.on('data', emit); conn.on('close', fail); conn.on('error', fail);
      conn.on('iceStateChanged', x => { if (x === 'failed') fail(); });
    });
    peer.on('error', e => { if (e.type === 'peer-unavailable' && !rejoin) { clearTimeout(timer); no('none'); } else fail(); });
  }
  return s;
}
