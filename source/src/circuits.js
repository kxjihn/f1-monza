// 서킷별 설정. s는 게임 좌표(m): 출발선이 startS에 오도록 s=0을 잡음
import monza from './monza.json';
import spa from './tracks/spa.json';
import silverstone from './tracks/silverstone.json';
import suzuka from './tracks/suzuka.json';
import monaco from './tracks/monaco.json';
const pit = (o) => {
  const P = { lane: 17, box: 21.2, wall: 8.6, garage: 26, box0: 14, step: 26.5, ...o };
  P.g0 = P.box0 - 59; P.g1 = P.box0 + 10 * P.step + 66; // 차고 건물 범위
  P.e ??= (P.limIn - P.in) * .8; P.x ??= P.out - P.limOut - 20; // 진입로, 출구로 길이
  P.w0 ??= Math.max(P.in + P.e * .7, P.g0 - 50); P.w1 ??= Math.min(P.g1 + 60, P.out - P.x * .5); // 피트 벽이 열려 있는 범위
  return P;
};
// 코너: [이름, 시작, 끝, 방향(1 오른쪽, -1 왼쪽), 바깥 런오프('a' 포장, 'g' 자갈), 제동 표지판]
const corners = a => a.map(([n, a, e, d, run, b]) => ({ n, a, e, d, run, b }));
const zonesOf = C => C.filter(c => c.run).map(c => { const l = c.run === 'g' ? 30 : 32; return [c.a, c.e, c.d > 0 ? l : 11, c.d > 0 ? 11 : l, c.run]; });
const mk = o => ({ run: 10.5, margin: 2.2, theme: 'park', zones: zonesOf(o.corners), brakes: o.corners.filter(c => c.b).map(c => c.b), ...o });
export const CIRCUITS = {
  monza: {
    id: 'monza', ko: '몬차', title: 'MONZA', gp: 'GRAN PREMIO D’ITALIA', venue: 'AUTODROMO NAZIONALE', laps: 53, startS: 309, data: monza, run: 10.5, margin: 2.2, theme: 'park',
    pit: pit({ in: -315, limIn: -58, limOut: 470, out: 660, w0: -165, w1: 478 }),
    drs: [{ det: 5040, on: 5545, len: 1075 }, { det: 2765, on: 2965, len: 830 }],
    corners: corners([['첫 시케인', 740, 1100, 1], ['로지아 시케인', 1960, 2330, -1], ['레스모 1', 2390, 2690, 1], ['레스모 2', 2735, 3040, 1], ['아스카리', 3770, 4330, -1], ['파라볼리카', 4990, 5475, 1]]),
    zones: [[770, 905, 24, 26, 'a'], [900, 1015, 34, 30, 'a'], [1230, 1820, 26, 9, 'g'], [2010, 2235, 30, 30, 'a'], [2470, 2650, 30, 11, 'g'], [2825, 2950, 30, 11, 'g'], [3800, 4000, 22, 32, 'a'], [3990, 4230, 34, 26, 'g'], [5010, 5440, 42, 10, 'g']],
    brakes: [872, 2100, 3905, 5120], barriers: [[0, 700], [760, 1030], [1960, 2260], [2440, 2680], [2800, 2980], [3780, 4250], [4900, 5800]],
    gates: [[1655, 'MONZA'], [4560, 'FORMULA 1'], [3250, 'AUTODROMO NAZIONALE']], banking: 3560, checker: [.6, 5790.4],
    stands: [[20, 195, -1, 17, 20, 15, 1], [205, 385, -1, 17, 20, 15, 1], [395, 520, -1, 17, 16, 12, 1], [560, 730, -1, 18, 11, 8, 0], [800, 890, 1, 34, 13, 9.5, 0], [1040, 1160, -1, 22, 11, 8, 0], [2020, 2120, 1, 38, 12, 9, 0], [2500, 2570, -1, 40, 11, 8, 0], [3830, 3930, -1, 34, 12, 9, 1], [4260, 4400, -1, 26, 12, 9, 0], [5080, 5160, -1, 50, 14, 11, 1], [5170, 5250, -1, 50, 14, 11, 1], [5450, 5600, -1, 20, 12, 9, 0], [5615, 5775, -1, 18, 18, 14, 1]]
  },
  spa: mk({
    id: 'spa', ko: '스파', title: 'SPA', gp: 'BELGIAN GRAND PRIX', venue: 'SPA-FRANCORCHAMPS', laps: 44, startS: 200, data: spa,
    pit: pit({ in: -250, limIn: -40, limOut: 200, out: 330, step: 14 }),
    drs: [{ det: 960, on: 1620, len: 700 }, { det: 6600, on: 540, len: 400 }],
    corners: corners([['라 소스', 350, 530, 1, 'a', 430], ['오 루즈', 1080, 1400, -1, 'a'], ['레 콤', 2380, 2800, 1, 'g', 2450], ['브뤼셀', 2980, 3270, 1, 'g', 3050], ['푸앙', 3780, 4220, -1, 'a'], ['파뉴', 4480, 4820, 1, 'g'], ['스타블로', 4930, 5330, 1, 'g'], ['버스 스톱', 6670, 6930, 1, 'a', 6780]])
  }),
  silverstone: mk({
    id: 'silverstone', ko: '실버스톤', title: 'SILVERSTONE', gp: 'BRITISH GRAND PRIX', venue: 'SILVERSTONE CIRCUIT', laps: 52, startS: 240, data: silverstone,
    pit: pit({ in: -230, limIn: -45, limOut: 300, out: 440, step: 20 }),
    drs: [{ det: 1190, on: 1490, len: 500 }, { det: 4190, on: 4490, len: 580 }],
    corners: corners([['애비', 480, 700, 1, 'a'], ['빌리지', 970, 1160, 1, 'a', 1040], ['더 루프', 1165, 1330, -1, 'a'], ['브루클랜즈', 1990, 2240, -1, 'a', 2080], ['럭필드', 2245, 2520, 1, 'g'], ['콥스', 3180, 3400, 1, 'g'], ['베케츠', 3720, 4300, -1, 'a'], ['스토', 5060, 5380, 1, 'g', 5150], ['클럽', 5600, 5880, -1, 'a']])
  }),
  suzuka: mk({
    id: 'suzuka', ko: '스즈카', title: 'SUZUKA', gp: 'JAPANESE GRAND PRIX', venue: 'SUZUKA CIRCUIT', laps: 53, startS: 260, data: suzuka, bridge: 4950,
    pit: pit({ in: -150, limIn: -30, limOut: 330, out: 500, step: 22 }),
    drs: [{ det: 5200, on: 5710, len: 700 }],
    corners: corners([['1·2 코너', 640, 960, 1, 'g', 700], ['S 커브', 1090, 1670, -1, 'g'], ['데그너', 2280, 2560, 1, 'g', 2350], ['헤어핀', 2820, 3100, -1, 'a', 2900], ['스푼', 3740, 4180, -1, 'g', 3800], ['130R', 4940, 5120, -1, 'a'], ['시케인', 5320, 5580, 1, 'a', 5390]])
  }),
  monaco: mk({
    id: 'monaco', ko: '모나코', title: 'MONACO', gp: 'GRAND PRIX DE MONACO', venue: 'CIRCUIT DE MONACO', laps: 78, startS: 190, data: monaco, theme: 'city', run: 7, margin: 1.5, tunnel: [1890, 2200],
    pit: pit({ in: -110, limIn: -20, limOut: 170, out: 300, step: 12, lane: 13.5, box: 17, wall: 7.2, garage: 21.5 }),
    drs: [{ det: 3000, on: 70, len: 330 }],
    corners: corners([['생트 데보트', 420, 580, 1, null, 460], ['마스네', 920, 1170, -1], ['카지노', 1180, 1300, 1], ['미라보', 1340, 1500, 1, null, 1400], ['헤어핀', 1510, 1620, -1], ['포르티에', 1630, 1800, 1], ['누벨 시케인', 2330, 2520, -1, null, 2380], ['타바크', 2600, 2750, -1], ['수영장', 2790, 3070, -1], ['라스카스', 3130, 3280, 1]])
  })
};
export const lapChoices = id => { const n = CIRCUITS[id].laps; return [3, 5, 10, Math.round(n / 2), n]; };
