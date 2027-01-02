// 지면 메시의 꼭짓점. 8m 격자를 쓰되 도로 근처에서 높낮이가 휘는 칸만 2m로 잘게 나눔
// (격자를 직선으로 이으면 움푹한 곳에서 지면이 도로 위로 솟아 차와 길을 덮음)
import { height } from './track.js';
const STEP = 8, SUB = 4, NEAR_DY = -.045, FAR_DY = -1.6, FAR = 60, PAD = 1400;

export function nearTerrain(T) {
  const G = T.grid, f = STEP / SUB, nx = Math.ceil(G.gw * G.cs / STEP), nz = Math.ceil(G.gh * G.cs / STEP), fine = new Uint8Array(nx * nz);
  const H = (a, b) => height(G.x0 + a * f, G.z0 + b * f);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (T.distAt(G.x0 + (i + .5) * STEP, G.z0 + (j + .5) * STEP) > 62) continue;
    const h00 = H(i * SUB, j * SUB), h10 = H((i + 1) * SUB, j * SUB), h01 = H(i * SUB, (j + 1) * SUB), h11 = H((i + 1) * SUB, (j + 1) * SUB);
    check: for (let b = 0; b <= SUB; b++) for (let a = 0; a <= SUB; a++) {
      const u = a / SUB, v = b / SUB, y = u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
      if (Math.abs(y - H(i * SUB + a, j * SUB + b)) > .02) { fine[j * nx + i] = 1; break check; }
    }
  }
  const pos = [], id = [], map = new Map(), W = nx * SUB + 1;
  const vert = (a, b, y) => { const k = b * W + a; let v = map.get(k); if (v === undefined) { v = pos.length / 3; map.set(k, v); pos.push(G.x0 + a * f, (y ?? H(a, b)) + NEAR_DY, G.z0 + b * f); } return v; };
  const isFine = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && fine[j * nx + i] === 1;
  // 잘게 나눈 칸을 먼저 만듦. 큰 칸과 맞닿은 변은 직선으로 이어 틈이 생기지 않게 함
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!fine[j * nx + i]) continue;
    const a0 = i * SUB, b0 = j * SUB, open = [i > 0 && !isFine(i - 1, j), i < nx - 1 && !isFine(i + 1, j), j > 0 && !isFine(i, j - 1), j < nz - 1 && !isFine(i, j + 1)];
    const at = (a, b) => {
      let y;
      if ((a === 0 && open[0]) || (a === SUB && open[1])) { const p = H(a0 + a, b0), q = H(a0 + a, b0 + SUB); y = p + (q - p) * b / SUB; }
      else if ((b === 0 && open[2]) || (b === SUB && open[3])) { const p = H(a0, b0 + b), q = H(a0 + SUB, b0 + b); y = p + (q - p) * a / SUB; }
      return vert(a0 + a, b0 + b, y);
    };
    for (let b = 0; b < SUB; b++) for (let a = 0; a < SUB; a++) { const p = at(a, b), q = at(a + 1, b), r = at(a, b + 1), s = at(a + 1, b + 1); id.push(p, r, q, q, r, s); }
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (fine[j * nx + i]) continue;
    const p = vert(i * SUB, j * SUB), q = vert((i + 1) * SUB, j * SUB), r = vert(i * SUB, (j + 1) * SUB), s = vert((i + 1) * SUB, (j + 1) * SUB); id.push(p, r, q, q, r, s);
  }
  return { pos, id, x0: G.x0, z0: G.z0, x1: G.x0 + nx * STEP, z1: G.z0 + nz * STEP };
}

// 먼 지면(60m 격자). 가까운 지면이 덮는 곳은 비워 둠: 겹쳐 두면 거친 격자가 도로 위로 몇 m씩 솟음
export function farTerrain(T, near) {
  const G = T.grid, x0 = G.x0 - PAD, z0 = G.z0 - PAD, nx = Math.ceil((G.gw * G.cs + PAD * 2) / FAR), nz = Math.ceil((G.gh * G.cs + PAD * 2) / FAR), pos = [], id = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * FAR, z = z0 + j * FAR; pos.push(x, height(x, z) + FAR_DY, z);
    if (i < nx && j < nz && !(x >= near.x0 && z >= near.z0 && x + FAR <= near.x1 && z + FAR <= near.z1)) { const q = j * (nx + 1) + i; id.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); }
  }
  return { pos, id };
}
