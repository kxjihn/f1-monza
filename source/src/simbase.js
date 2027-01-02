import { mod, clamp, lerp, smooth } from './track.js';
// 시뮬레이션 공통 상수와 타이어 특성
export const G = 9.81, L = 3.4, A = 1.84, B = L - A, HCG = .3, RHO = .6;
export const COMP = { S: { mu: 1.93, wear: 1.75 }, M: { mu: 1.875, wear: 1.08 }, H: { mu: 1.83, wear: .74 }, I: { mu: 1.6, wear: 1.5 }, W: { mu: 1.5, wear: 1.3 } };
export const WETMU = { S: .82, M: .8, H: .76, I: 1.36, W: 1.34 };
export const muOf = (c, w) => lerp(COMP[c].mu, WETMU[c], +w);
export let DRS = [{ det: 5040, on: 5545, len: 1075 }, { det: 2765, on: 2965, len: 830 }];
export const setDRS = z => { DRS = z; };
export const TWIN = { S: [82, 112], M: [86, 116], H: [90, 122], I: [45, 88], W: [35, 78] }; // 타이어 적정 온도(섭씨)
export const tgrip = (c, t) => { const [a, b] = TWIN[c]; return 1 - .1 * smooth(0, 45, a - t) - .11 * smooth(0, 45, t - b); };
export const PITV = 44.4; // 피트 제한 속도 160km/h (실제는 80km/h, 게임에서는 대기 시간을 줄임)
export const PI = Math.PI, angd = (a, b) => mod(a - b + PI, 2 * PI) - PI;
const FADE = { S: .17, M: .11, H: .07, I: .1, W: .09 }; // 다 닳을 때까지 잃는 접지력: 부드러울수록 크게 느껴짐
export const wearGrip = (w, c = 'M') => 1 - FADE[c] * w - .34 * Math.max(0, w - .72) ** 1.5 * 3.2; // 72% 이후에는 급격히 떨어짐
export const GEAR = [0, 92, 128, 164, 200, 238, 278, 318, 366].map(k => k / 3.6);
export const icePower = r => 400e3 * clamp(.52 + .62 * r - .13 * r ** 6, 0, 1);
