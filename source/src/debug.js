// 물리 디버그 화면 (I 키): 바퀴별 하중·슬립각·슬립률·접지력 사용량, G, 회전속도를 실제 물리 값 그대로 보여 줌
const N = ['왼앞', '오른앞', '왼뒤', '오른뒤'], deg = 57.2958;
export function makeDebug(ui) {
  const el = document.createElement('div'); el.id = 'dbg'; el.hidden = true; el.innerHTML = '<canvas width="700" height="640"></canvas>'; ui.append(el);
  const cv = el.firstChild, g = cv.getContext('2d'), tr = []; let last = 0, on = false;
  const col = u => u > 1.08 ? '#ff4b3a' : u > .88 ? '#ffc93a' : '#3ad17a', tx = (s, x, y, c = '#e9eef3', f = 21, a = 'left', w = 500) => { g.fillStyle = c; g.font = `${w} ${f}px Pretendard,system-ui,sans-serif`; g.textAlign = a; g.fillText(s, x, y); };
  return {
    toggle() { on = !on; el.hidden = !on; tr.length = 0; return on; }, get on() { return on; },
    update(P, now) {
      if (!on || !P.wh || now - last < 50) return; last = now; g.clearRect(0, 0, 700, 640);
      // 바퀴별 표
      P.wh.forEach((w, i) => {
        const x = i % 2 ? 360 : 14, y = i < 2 ? 14 : 204, c = col(w.use); g.fillStyle = '#ffffff12'; g.fillRect(x, y, 326, 180); g.fillStyle = c; g.fillRect(x, y, 6, 180);
        tx(N[i], x + 20, y + 30, '#fff', 22, 'left', 700); tx(['노면', '연석', '잔디', '자갈', '도로 밖'][w.surf] || '', x + 312, y + 30, '#aab4bf', 19, 'right');
        const row = (l, v, k) => { tx(l, x + 20, y + 62 + k * 28, '#aab4bf', 19); tx(v, x + 312, y + 62 + k * 28, '#fff', 20, 'right', 600); };
        row('하중', `${(w.load / 1000).toFixed(1)} kN`, 0); row('슬립각', `${(-w.sa * deg).toFixed(1)}°`, 1); row('슬립률', `${(w.sr * 100).toFixed(0)} %`, 2); row('온도', `${w.temp.toFixed(0)} °C`, 3);
        g.fillStyle = '#ffffff20'; g.fillRect(x + 20, y + 162, 292, 8); g.fillStyle = c; g.fillRect(x + 20, y + 162, 292 * Math.min(1, w.use / 1.3), 8); g.fillStyle = '#fff'; g.fillRect(x + 20 + 292 / 1.3, y + 159, 2, 14);
      });
      // G 원과 최근 자취
      const cx = 130, cy = 516, R = 104, k = R / 6; tr.push([P.gy || 0, P.gx || 0]); if (tr.length > 60) tr.shift(); g.strokeStyle = '#ffffff30'; g.lineWidth = 1.5; for (const q of [2, 4, 6]) { g.beginPath(); g.arc(cx, cy, q * k, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
      g.strokeStyle = '#ffc93a90'; g.lineWidth = 3; g.beginPath(); tr.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](cx + a * k, cy - b * k)); g.stroke(); g.fillStyle = '#ffc93a'; g.beginPath(); g.arc(cx + (P.gy || 0) * k, cy - (P.gx || 0) * k, 7, 0, 7); g.fill(); tx('6G', cx + R - 2, cy - 8, '#aab4bf', 16, 'right');
      const v = P.vx * 3.6, L = [['횡G', `${Math.abs(P.gy || 0).toFixed(2)} G ${Math.abs(P.gy) < .1 ? '' : P.gy > 0 ? '오른쪽' : '왼쪽'}`], ['종G', `${(P.gx || 0).toFixed(2)} G`], ['회전속도', `${(P.r * deg).toFixed(0)} °/s`], ['옆미끄럼', `${(P.vx > 6 ? Math.atan2(P.vy, P.vx) * deg : 0).toFixed(1)}°`], ['조향각', `${(P.steer * deg).toFixed(1)}°`], ['다운포스', `${((P.df || 0) / 1000).toFixed(1)} kN`], ['균형', P.bal < 0 ? '언더스티어' : P.bal > 0 ? '오버스티어' : '중립']];
      L.forEach(([a, b], i) => { tx(a, 270, 424 + i * 31, '#aab4bf', 20); tx(b, 686, 424 + i * 31, a === '균형' && P.bal ? '#ffc93a' : '#fff', 21, 'right', 600); }); tx('물리 120Hz 고정, 바퀴 계산 960Hz', 14, 636, '#8c97a3', 16);
    }
  };
}
