// 내 컴퓨터에서 테스트할 때 쓰는 서버: node server/node.js [포트] [게임 HTML 경로]
import http from 'http'; import fs from 'fs'; import { WebSocketServer } from 'ws'; import { Room, CODE } from './room.js';
import { handleRank, memStore } from './rank.js';
const ranks = memStore(); // 테스트용이라 서버를 끄면 랭킹이 사라짐
const port = +(process.argv[2] || 8787), file = process.argv[3] || new URL('../dist/index.html', import.meta.url).pathname, rooms = new Map();
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; if (p.startsWith('/api/')) { let b = ''; q.on('data', d => { if (b.length < 4e5) b += d; }); q.on('end', async () => { const x = await handleRank(ranks, { method: q.method, url: q.url, body: b, ip: q.socket.remoteAddress }); r.writeHead(x.status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); r.end(JSON.stringify(x.json)); }); return; } if (p !== '/' && p !== '/index.html') { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); fs.createReadStream(file).pipe(r); });
const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
srv.on('upgrade', (q, s, h) => { const code = q.url.split('?')[0].match(/^\/room\/(\d{6})$/)?.[1]; if (!code || !CODE.test(code)) return s.destroy(); wss.handleUpgrade(q, s, h, ws => {
  if (!rooms.has(code)) rooms.set(code, new Room(code)); const R = rooms.get(code); let m = null;
  ws.on('message', (d, bin) => { if (!m) { if (bin) return ws.close(); let j; try { j = JSON.parse(d); } catch { return ws.close(); } if (j?.t !== 'hi') return ws.close(); m = R.join(ws, j); return; } if (bin) R.bin(m, d); else R.text(m, d.toString()); });
  ws.on('close', () => m && R.leave(m, ws)); ws.on('error', () => { });
}); });
setInterval(() => { for (const [k, R] of rooms) if (R.sweep()) rooms.delete(k); }, 5000).unref();
srv.listen(port, () => console.log('http://localhost:' + port));
