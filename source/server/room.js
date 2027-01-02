// 방 하나의 규칙. 네트워크 종류와 상관없이 같은 코드를 씀 (Cloudflare worker.js, Node node.js)
// 서버는 레이스를 계산하지 않고 대기실 상태를 관리하고 주행 데이터를 다른 참가자에게 넘기기만 함
export const MAX = 10, KEEP = 25000; // 최대 인원, 연결이 끊긴 자리를 지켜 주는 시간(ms)
export const CODE = /^\d{6}$/;
const clean = s => String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 8) || '드라이버';
const DRV = /^[A-Z]{3}$/, COMP = /^[SMHIW]$/;
const pick = (v, a, d) => a.includes(v) ? v : d;
const cleanOpts = o => ({ track: pick(o?.track, ['monza', 'spa', 'silverstone', 'suzuka', 'monaco'], 'monza'), laps: pick(o?.laps, [3, 5, 10, 22, 26, 27, 39, 44, 52, 53, 78], 5), time: pick(o?.time, ['day', 'dusk', 'night'], 'night'), wet: pick(o?.wet, [false, true, 'var'], false), grid: pick(o?.grid, [1, 5, 11], 1), diff: pick(o?.diff, ['easy', 'normal', 'hard'], 'normal'), wear: pick(o?.wear, ['scaled', 'real'], 'scaled'), ai: pick(o?.ai, [0, 10, 22], 22) });
export class Room {
  constructor(code, now = Date.now) { this.code = code; this.now = now; this.ms = []; this.host = 0; this.phase = 'lobby'; this.opts = cleanOpts(); this.cfg = null; this.next = 1; }
  get size() { return this.ms.length; }
  send(m, o) { if (m.ws) try { m.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch { } }
  all(o) { const s = JSON.stringify(o); for (const m of this.ms) this.send(m, s); }
  state() { return { t: 'room', code: this.code, host: this.host, phase: this.phase, opts: this.opts, max: MAX, ms: this.ms.map(m => ({ id: m.id, name: m.name, drv: m.drv, comp: m.comp, ready: m.ready, on: !!m.ws, race: m.race })) }; }
  sync() { this.all(this.state()); }
  freeDrv(want, me) { const used = new Set(this.ms.filter(m => m !== me).map(m => m.drv)); return DRV.test(want) && !used.has(want) ? want : null; }
  // ws: send(text|binary), close()가 있는 객체. 돌려준 값이 null이면 입장 거절
  join(ws, h) {
    this.sweep(); const no = m => { try { ws.send(JSON.stringify({ t: 'no', m })); ws.close(1000, m); } catch { } return null; };
    const tok = typeof h.tok === 'string' && h.tok.length >= 16 && h.tok.length <= 64 ? h.tok : null; if (!tok) return no('bad');
    let m = this.ms.find(a => a.tok === tok); // 끊겼던 사람이 같은 자리로 돌아옴
    if (m) { const old = m.ws; m.ws = ws; m.off = 0; if (old && old !== ws) try { old.close(4000, 'moved'); } catch { } }
    else {
      if (h.make && this.ms.length) return no('taken'); if (!h.make && !this.ms.length) return no('none'); if (this.ms.length >= MAX) return no('full');
      m = { id: this.next++, tok, ws, name: clean(h.name), drv: null, comp: 'M', ready: false, off: 0, race: false, n: 0, w: 0 };
      m.drv = this.freeDrv(h.drv, m) || (Array.isArray(h.alt) ? h.alt.slice(0, 30).find(d => this.freeDrv(d, m)) : null); if (!m.drv) return no('bad');
      this.ms.push(m); if (!this.host) this.host = m.id;
    }
    this.elect();
    this.send(m, { t: 'you', id: m.id, now: this.now() }); this.sync(); if (this.phase === 'race' && m.race) this.send(m, { t: 'start', cfg: this.cfg, back: 1 }); return m;
  }
  leave(m, ws, gone) { // gone: 스스로 나감
    if (!this.ms.includes(m) || (ws && m.ws !== ws)) return; m.ws = null; m.off = this.now(); if (gone || this.phase === 'lobby' && !this.ms.some(a => a.ws)) this.ms = this.ms.filter(a => a !== m); this.elect(); this.sweep(); this.sync();
  }
  elect() { const h = this.ms.find(m => m.id === this.host), race = this.phase === 'race'; if (h?.ws && (!race || h.race)) return; const n = race && this.ms.find(m => m.ws && m.race) || (h?.ws ? h : this.ms.find(m => m.ws)); if (n) this.host = n.id; else if (!h) this.host = this.ms[0]?.id || 0; } // 방장이 끊기거나 레이스에서 빠지면 달리는 사람이 이어받아 AI를 계산함
  sweep() { const t = this.now(), n = this.ms.length; this.ms = this.ms.filter(m => m.ws || t - m.off < KEEP); if (!this.ms.length) { this.phase = 'lobby'; this.cfg = null; this.host = 0; this.opts = cleanOpts(); return true; } if (this.ms.length !== n) { this.elect(); this.endIfEmpty(); this.sync(); } return false; }
  endIfEmpty() { if (this.phase === 'race' && !this.ms.some(m => m.race)) { this.phase = 'lobby'; this.cfg = null; } }
  // 1초에 80개를 넘는 메시지는 버림
  flood(m) { const t = this.now(); if (t - m.w > 1000) { m.w = t; m.n = 0; } return ++m.n > 80; }
  text(m, s) {
    if (s.length > 4096 || this.flood(m)) return; let d; try { d = JSON.parse(s); } catch { return; } if (!d || typeof d !== 'object') return; const host = m.id === this.host;
    if (d.t === 'ping') return this.send(m, { t: 'pong', c: +d.c || 0, s: this.now() });
    if (d.t === 'me') { if (this.phase === 'race' && m.race) return; if (d.name != null) m.name = clean(d.name); if (d.drv) m.drv = this.freeDrv(d.drv, m) || m.drv; if (COMP.test(d.comp)) m.comp = d.comp; if (typeof d.ready === 'boolean') m.ready = d.ready; return this.sync(); }
    if (d.t === 'bye') { const w = m.ws; this.leave(m, w, true); this.endIfEmpty(); this.sync(); try { w.close(1000, 'bye'); } catch { } return; }
    if (d.t === 'quit' && this.phase === 'race' && m.race) { m.race = false; this.elect(); this.endIfEmpty(); return this.sync(); }
    if (!host) return;
    if (d.t === 'opts' && this.phase === 'lobby') { this.opts = cleanOpts(d.o); return this.sync(); }
    if (d.t === 'kick' && this.phase === 'lobby') { const k = this.ms.find(a => a.id === d.id); if (k && k !== m) { this.send(k, { t: 'no', m: 'kick' }); const w = k.ws; this.leave(k, w, true); try { w?.close(1000, 'kick'); } catch { } } return; }
    if (d.t === 'lobby' && this.phase === 'race') { this.phase = 'lobby'; this.cfg = null; for (const a of this.ms) a.ready = a.race = false; return this.sync(); }
    if (d.t === 'start' && this.phase === 'lobby') { // 난수와 출발 순서는 서버가 정해 모두 같은 값을 씀
      this.phase = 'race'; const R = Math.random, o = this.opts, on = this.ms.filter(a => a.ws); for (const a of this.ms) a.race = !!a.ws; const len = o.laps * 88, plan = o.wet === 'var' ? [{ t: len * (.22 + R() * .3), r: .55 + R() * .45 }] : null; if (plan && R() < .6) plan.push({ t: plan[0].t + len * (.25 + R() * .2), r: 0 });
      this.cfg = { at: this.now() + 9000, hold: .4 + R() * 1.8, seed: R() * 2 ** 31 | 0, plan, opts: o, hs: on.map(a => ({ id: a.id, name: a.name, drv: a.drv, comp: o.wet === true && 'SMH'.includes(a.comp) ? 'I' : a.comp })).sort(() => R() - .5) }; this.all({ t: 'start', cfg: this.cfg }); this.sync();
    }
  }
  // 주행 데이터: 첫 바이트를 보낸 사람 번호로 덮어써서 전달
  bin(m, buf) { const u = new Uint8Array(buf); if (u.length < 8 || u.length > 2048 || this.flood(m) || this.phase !== 'race' || !m.race) return; const o = u.slice(); o[0] = m.id & 255; for (const a of this.ms) if (a !== m && a.race && a.ws) try { a.ws.send(o); } catch { } }
}
