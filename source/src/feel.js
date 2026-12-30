// 물리 상태를 연출 값으로 바꿈: 바퀴별 연기·자국·소리 세기와 카메라 흔들림
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const cache = new WeakMap();
// [FL, FR, RL, RR] 각각 { lock 잠김, spin 헛돎, side 옆미끄럼, curb 연석 } (모두 0~1). c.wh가 없으면(AI 차) 차 단위 값으로 추정
export function wheels(c) {
  let w = cache.get(c); if (!w) cache.set(c, w = [0, 1, 2, 3].map(() => ({ lock: 0, spin: 0, side: 0, curb: 0 }))); const slow = sm(3, 9, Math.abs(c.v)), air = c.yo > .05 || c.flip || c.pit;
  for (let i = 0; i < 4; i++) {
    const o = w[i], h = c.wh?.[i], front = i < 2; if (air) { o.lock = o.spin = o.side = o.curb = 0; continue; }
    if (h) { o.lock = sm(.3, .85, -h.sr) * slow; o.spin = sm(.14, .6, h.sr); o.side = sm(.13, .32, Math.abs(h.sa)) * slow; o.curb = h.curb || 0; if (h.load < 60) o.lock = o.spin = o.side = 0; }
    else { o.lock = front ? (c.lk ?? (c.lock ? .7 : 0)) * slow : 0; o.spin = front ? 0 : sm(.2, 1, c.wspin || 0); o.side = sm(.15, .9, c.slipF == null ? (c.loose ? c.slipA || 0 : 0) : front ? c.slipF * 7 : c.slipR * 9) * slow; o.curb = c.surf === 1 ? 1 : 0; }
  } return w;
}
export const SHAKE = { off: 0, low: .45, mid: 1 };
export function makeFeel() {
  let kc = 0, side = 0, bump = 0, bv = 0, lk = 0, off = 0, last = 0; const out = { x: 0, y: 0, roll: 0, curb: 0, side: 0 };
  // 서로 어긋난 느린 파형 3개를 섞어 규칙적인 떨림으로 느껴지지 않게 함 (최고 약 13Hz라 60fps에서도 매끄러움)
  const n = (t, f, p) => (Math.sin(t * f + p) + .6 * Math.sin(t * f * 1.37 + p * 2.1) + .35 * Math.sin(t * f * .61 + p * 3.3)) / 1.95;
  return {
    out, reset() { kc = side = bump = bv = lk = off = last = 0; },
    // P: 플레이어 차, k: 흔들림 세기(0~1), near: 1이면 차에 붙은 시점
    shake(P, dt, t, k = 1, near = 0) {
      const w = wheels(P), v = Math.abs(P.vx), L = Math.max(w[0].curb, w[2].curb), R = Math.max(w[1].curb, w[3].curb), c = (L + R) / 2 > 0 ? Math.max(L, R) * .6 + (L + R) * .2 : 0, sp = cl(v / 45);
      const d = Math.min(dt, .05); kc += (c - kc) * (1 - Math.exp(-d * (c > kc ? 16 : 7))); side += ((R - L) - side) * (1 - Math.exp(-d * 10)); lk += (Math.max(w[0].lock, w[1].lock) - lk) * (1 - Math.exp(-d * 12)); off += ((P.surf > 1 && P.surf < 4 ? 1 : 0) - off) * (1 - Math.exp(-d * 8));
      if (c - last > .25) bv += (c - last) * .16 * sp; last = c; bv += (-bump * 900 - bv * 22) * d; bump += bv * d; // 올라탈 때 한 번 툭 치고 가라앉음
      const amp = (v * v * 8e-7 + kc * .0105 * sp + off * .021 * cl(v / 25) + lk * .0075 + (P.brk || 0) * cl(v / 60) * .0022) * k * (near ? .55 : 1);
      out.y = n(t, 58, .3) * amp + bump * k * (near ? .6 : 1); out.x = n(t, 43, 1.7) * amp * .7; out.roll = (n(t, 37, 2.4) * amp * .35 + side * kc * .006 * sp) * k; out.curb = kc; out.side = side; return out;
    }
  };
}
