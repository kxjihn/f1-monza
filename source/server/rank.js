// 타임어택 글로벌 랭킹 규칙. 저장소(get, put, delete, list)만 넘겨받아 Cloudflare worker.js와 Node node.js가 같이 씀
// 기록은 브라우저가 계산해 보내므로 완전한 부정 방지는 아님. 말이 안 되는 시간과 주행 경로만 걸러냄
export const TRACKS = { monza: 5790, spa: 7000, silverstone: 5890, suzuka: 5800, monaco: 3340 }; // 서킷 길이(m)
export const TIERS = ['easy', 'basic', 'normal', 'skilled', 'pro', 'custom'];
const KEEP = 300, TOP = 50, MAXBODY = 300000, VMAX = 105; // 등급별 보관 수, 보여주는 수, m/s
const cleanName = s => String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 12);
const uidOk = s => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s);
export async function pubId(uid) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid)); return [...new Uint8Array(h)].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join(''); }

export function checkGhost(g, time, len) { // p: [t, x, z, 방향] 반복, b: 25m마다의 통과 시간
  const p = g?.p, b = g?.b; if (!Array.isArray(p) || !Array.isArray(b) || p.length % 4 || p.length < 400 || p.length > 40000 || b.length > 600 || !p.every(Number.isFinite) || !b.every(v => Number.isFinite(v) || v === null)) return false;
  if (p[0] > .3 || Math.abs(p[p.length - 4] - time) > .3) return false;
  let run = 0; for (let i = 4; i < p.length; i += 4) { const dt = p[i] - p[i - 4], d = Math.hypot(p[i + 1] - p[i - 3], p[i + 2] - p[i - 2]); if (dt <= 0 || dt > 1 || d > VMAX * dt + 1.5) return false; run += d; }
  return run > len * .93 && run < len * 1.15;
}

// 한 사람당 등급별 최고 기록 하나. '전체'에서는 그중 가장 빠른 것 하나만 셈
async function table(store, track, tier) {
  const m = await store.list({ prefix: tier === 'all' ? `r:${track}:` : `r:${track}:${tier}:` }), best = new Map();
  for (const r of m.values()) { const a = best.get(r.id); if (!a || r.time < a.time || r.time === a.time && r.date < a.date) best.set(r.id, r); }
  return [...best.values()].sort((a, b) => a.time - b.time || a.date - b.date);
}
const pack = (rows, me) => { const i = rows.findIndex(r => r.id === me), out = (r, k) => ({ rank: k + 1, id: r.id, name: r.name, time: r.time, date: r.date, tier: r.tier }); return { total: rows.length, rows: rows.slice(0, TOP).map(out), me: me || '', mine: i < 0 ? null : { ...out(rows[i], i), ahead: i ? +(rows[i].time - rows[i - 1].time).toFixed(3) : 0 } }; };

const hits = new Map(); // 같은 곳에서 1분에 30번까지만 저장
function flood(ip, now) { let h = hits.get(ip); if (!h || now - h.t > 60000) hits.set(ip, h = { t: now, n: 0 }); if (hits.size > 5000) hits.clear(); return ++h.n > 30; }

export async function handleRank(store, { method, url, body, ip = '', now = Date.now() }) {
  const u = new URL(url, 'http://x'), q = k => u.searchParams.get(k), path = u.pathname, no = (status, error) => ({ status, json: { error } });
  if (method === 'GET') {
    const uid = q('uid'), me = uidOk(uid) ? await pubId(uid) : '';
    if (path === '/api/champions') { const out = {}; for (const t of Object.keys(TRACKS)) { const r = pack(await table(store, t, 'all'), me); out[t] = { total: r.total, first: r.rows[0] || null, mine: r.mine }; } return { status: 200, json: out }; }
    const track = q('track'), tier = q('tier') || 'all'; if (!Object.hasOwn(TRACKS, track) || tier !== 'all' && !TIERS.includes(tier)) return no(400, 'bad');
    if (path === '/api/rank') return { status: 200, json: pack(await table(store, track, tier), me) };
    if (path === '/api/ghost') { const id = q('id') || ''; if (!/^[0-9a-f]{12}$/.test(id) || tier === 'all') return no(400, 'bad'); const g = await store.get(`g:${track}:${tier}:${id}`); return g ? { status: 200, json: JSON.parse(g) } : no(404, 'none'); }
    return no(404, 'none');
  }
  if (method !== 'POST' || path !== '/api/rank') return no(404, 'none');
  if (typeof body !== 'string' || body.length > MAXBODY) return no(413, 'big'); if (flood(ip, now)) return no(429, 'slow');
  let d; try { d = JSON.parse(body); } catch { return no(400, 'bad'); }
  const { uid, track, tier, time } = d || {}, name = cleanName(d?.name), len = Object.hasOwn(TRACKS, track) && TRACKS[track];
  if (!uidOk(uid) || !len || !TIERS.includes(tier) || !name || !Number.isFinite(time) || time < len / 95 || time > 900) return no(400, 'bad');
  if (!checkGhost(d.ghost, time, len)) return no(400, 'ghost');
  const id = await pubId(uid), key = `r:${track}:${tier}:${id}`, old = await store.get(key), better = !old || time < old.time;
  if (better) { await store.put(key, { id, name, time: +time.toFixed(3), date: now, tier }); await store.put(`g:${track}:${tier}:${id}`, JSON.stringify({ t: time, p: d.ghost.p, b: d.ghost.b })); } else if (old.name !== name) await store.put(key, { ...old, name });
  if (better && !old) { const m = [...(await store.list({ prefix: `r:${track}:${tier}:` })).values()]; if (m.length > KEEP) for (const r of m.sort((a, b) => a.time - b.time).slice(KEEP)) { await store.delete(`r:${track}:${tier}:${r.id}`); await store.delete(`g:${track}:${tier}:${r.id}`); } }
  return { status: 200, json: { saved: better, ...pack(await table(store, track, tier), id), all: pack(await table(store, track, 'all'), id).mine } };
}
export const memStore = () => { const m = new Map(); return { get: async k => m.get(k), put: async (k, v) => { m.set(k, v); }, delete: async k => m.delete(k), list: async ({ prefix }) => new Map([...m].filter(([k]) => k.startsWith(prefix))) }; };
