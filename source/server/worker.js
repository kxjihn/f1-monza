// Cloudflare Workers 배포용. 방 번호마다 Durable Object 하나가 생기므로 같은 번호는 항상 같은 방에 모임
import { Room as Core, CODE } from './room.js';
export class RaceRoom {
  constructor() { this.R = null; this.tm = 0; }
  async fetch(q) {
    const code = new URL(q.url).pathname.slice(6), [client, ws] = Object.values(new WebSocketPair()); ws.accept(); ws.binaryType = 'arraybuffer'; const R = this.R ||= new Core(code); let m = null;
    ws.addEventListener('message', e => { const s = typeof e.data === 'string'; if (!m) { let j; try { j = s && JSON.parse(e.data); } catch { } if (j?.t !== 'hi') return ws.close(1008); m = R.join(ws, j); return; } if (s) R.text(m, e.data); else R.bin(m, e.data); });
    const bye = () => m && R.leave(m, ws); ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    this.tm ||= setInterval(() => { if (R.sweep()) { clearInterval(this.tm); this.tm = 0; } }, 5000); // 방이 비면 타이머를 꺼서 사용량이 늘지 않게 함
    return new Response(null, { status: 101, webSocket: client });
  }
}
export default {
  async fetch(q, env) {
    const u = new URL(q.url), code = u.pathname.match(/^\/room\/(\d{6})$/)?.[1]; if (!code) return env.ASSETS.fetch(q);
    if (!CODE.test(code) || q.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const o = q.headers.get('Origin'); if (o && o !== env.PAGES_ORIGIN && new URL(o).host !== u.host) return new Response('origin', { status: 403 }); // 다른 사이트에서 접속하는 것을 막음
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(q);
  }
};
