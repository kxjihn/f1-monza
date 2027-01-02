import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { height, mod, clamp, lerp, smooth, PIT, START_S, CIRCUIT, normalAt } from './track.js';
import * as X from './tex.js';
import { nearTerrain, farTerrain } from './terrain.js';
import { TEAMS } from './teams.js';
import { DRS } from './sim.js';
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
export const U = { uWet: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uNoise: { value: null }, uAN: { value: null }, uV: { value: 0 }, uLine: { value: 0 }, uRain: { value: 0 } };
const PRE = `
uniform float uWet,uTime,uNight,uReflOn,uRain;uniform sampler2D uRefl,uNoise,uAN;uniform mat4 uReflM;varying vec3 vW;
float puddle(vec2 p){float a=texture2D(uNoise,p/47.).r*.62+texture2D(uNoise,p/13.+.3).g*.38;return smoothstep(.47,.66,a);}
vec3 ripple(vec2 p){vec2 r=vec2(0.);for(int i=0;i<2;i++){vec2 q=p*(6.5+float(i)*3.7)+float(i)*7.3;vec2 c=floor(q),f=fract(q)-.5;float h=fract(sin(dot(c,vec2(127.1,311.7)))*43758.5453);float t=fract(uTime*1.6+h);vec2 o=vec2(fract(h*17.),fract(h*91.))-.5;f-=o*.5;float d=length(f);float w=sin((d-t*.42)*42.)*smoothstep(.11,.0,abs(d-t*.42))*(1.-t);r+=f/(d+.01)*w;}return vec3(r.x,0.,r.y);}
vec3 planar(vec3 w,vec2 off,float rough){vec4 p=uReflM*vec4(w,1.);vec2 uv=p.xy/p.w+off;float str=rough*.16,j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;vec3 s=vec3(0.);float W=0.;for(int i=-4;i<=4;i++){float k=(float(i)+j)/4.;float g=exp(-k*k*2.2);s+=min(textureLod(uRefl,clamp(uv+vec2(k*str*.12,k*str),vec2(.002),vec2(.998)),1.+rough*4.).rgb,vec3(24.))*g;W+=g;}return s/W;}
`;
let pid = 0;
function patch(m, frag, opts = {}) { const id = 'mz' + CIRCUIT.id + pid++; m.customProgramCacheKey = () => id;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, opts.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + (opts.vhead || '')).replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;' + (opts.vmain || ''));
    let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PRE + (opts.fhead || '') + '\nfloat gWet=0.,gPud=0.;vec3 gN=vec3(0.);');
    f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + frag.color).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (frag.rough || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(gN,0.)).xyz);')
      .replace('#include <opaque_fragment>', `
if(gWet*uReflOn>.01){vec3 V=normalize(cameraPosition-vW);float nv=clamp(V.y,0.,1.);float F=.03+.97*pow(1.-nv,5.);F=mix(F*.62,F*1.05+.02,gPud)*gWet;float r=mix(.62,.1,gPud);vec3 R=planar(vW,gN.xz*vec2(.35,.5),r);outgoingLight=mix(outgoingLight,R,clamp(F,0.,.92));}
#include <opaque_fragment>`);
    s.fragmentShader = f;
  }; return m;
}
function geo(pos, uv, idx, extra = {}) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); for (const k in extra) g.setAttribute(k, new THREE.Float32BufferAttribute(extra[k][0], extra[k][1])); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > .1)) n.setXYZ(i, 0, 1, 0); return g; }
// 단면을 트랙을 따라 밀어냄. cols(i,s)->[[lat,dy,u],...] 또는 null(끊김)
function sweep(T, i0, i1, st, cols, extraF) {
  const pos = [], uv = [], id = [], ex = extraF ? [] : null; let prev = -1, nc = 0;
  for (let i = i0; i <= i1; i += st) {
    const m = mod(i, T.N), c = cols(m, i * T.ds); if (!c) { prev = -1; continue; } const b = pos.length / 3; nc = c.length;
    for (const [lat, dy, u] of c) { const x = T.x[m] + T.rx[m] * lat, z = T.z[m] + T.rz[m] * lat; pos.push(x, height(x, z) + dy + T.lift[m], z); uv.push(u ?? lat, i * T.ds); if (ex) ex.push(...extraF(m, lat)); }
    if (prev >= 0) for (let k = 0; k < nc - 1; k++) id.push(prev + k, prev + k + 1, b + k, prev + k + 1, b + k + 1, b + k); prev = b;
  }
  return geo(pos, uv, id, ex ? { aR: [ex, 3] } : {});
}
export function buildWorld(T, renderer) {
  const CC = CIRCUIT, city = CC.theme === 'city';
  const W = new THREE.Group(), refl = []; X.reseed(4242);
  U.uNoise.value = X.noiseTex(); U.uAN.value = X.asphaltN();
  const add = (g, m, o = {}) => { const e = new THREE.Mesh(g, m); e.receiveShadow = o.rs ?? true; e.castShadow = !!o.cs; if (o.refl) e.layers.enable(1); if (o.order) e.renderOrder = o.order; W.add(e); return e; };
  const N = T.N, idx = s => Math.round(s / T.ds);
  // ---------------- 노면 ----------------
  const roadM = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92, envMapIntensity: .6 }), {
    color: `
 float lat=vR.x,s=vS;vec2 P=vW.xz;float n1=texture2D(uNoise,P/29.).r,n2=texture2D(uNoise,P/5.3).g,n3=texture2D(uNoise,P*1.7).b;
 vec3 c=vec3(.098,.099,.104)*(.72+.42*n1+.2*n2)*(.62+.8*n3);
 float rl=lat-vR.y;float lane=exp(-rl*rl/2.6);float tr=exp(-pow(abs(rl)-.78,2.)/.09);float st=texture2D(uNoise,vec2(lat*.33,s/210.)).r;
 c*=1.-.34*lane*(.55+.6*st)-.2*tr*st;
 float seam=smoothstep(.035,.0,abs(abs(lat)-2.05+.12*sin(s*.013)))*.35;c*=1.-seam;
 float e=vR.z-abs(lat);float aa=fwidth(lat)+.004;float ln=smoothstep(.1-aa,.1,e)*(1.-smoothstep(.27,.27+aa,e));
 float worn=.72+.28*n2-.35*smoothstep(.55,.9,st)*n3;c=mix(c,vec3(.72)*worn,ln);
 float ch=${CC.checker ? `step(abs(s-${CC.checker[0].toFixed(1)}),.6)+step(abs(s-${CC.checker[1].toFixed(1)}),.0)` : '0.'};if(ch>.5&&e>.3){float q=mod(floor(s/.6)+floor(lat/.6),2.);c=mix(vec3(.03),vec3(.75),q);}
 if(abs(s-${START_S.toFixed(1)})<.2&&e>.3)c=vec3(.75);
 float pool=.8+.34*cos(s*6.2831/42.);c*=mix(1.,pool,uNight);
 gPud=puddle(P)*(1.-.45*lane)*uWet;gWet=uWet;c*=mix(1.,mix(.42,.2,gPud),uWet);
 vec3 an=texture2D(uAN,P*.9).xyz*2.-1.;float fd=1./(1.+length(cameraPosition-vW)*.05);gN=vec3(an.x,0.,an.y)*.42*mix(1.,mix(.55,.03,gPud),uWet)*fd;
 if(uRain>.05&&uWet>.2&&fd>.3)gN+=ripple(P)*.11*min(1.,uRain*1.3)*(.3+gPud)*fd;
 if(uLine>.5){float w=abs(rl);float d=step(.42,fract(s/7.));vec3 lc=uV>vP+2.5?vec3(1.6,.05,.03):uV>vP-4.?vec3(1.5,.85,.05):vec3(.05,1.1,.3);float fade=smoothstep(170.,60.,length(cameraPosition-vW));c=mix(c,lc*mix(.8,.45,uNight),smoothstep(.15,.1,w)*d*.6*fade);}
 diffuseColor.rgb=c;`, rough: 'roughnessFactor=mix(.93,mix(.42,.12,gPud),gWet);'
  }, { vhead: 'attribute vec3 aR;attribute float aP;varying vec3 vR;varying float vS,vP;', vmain: 'vR=aR;vS=uv.y;vP=aP;', fhead: 'varying vec3 vR;varying float vS,vP;uniform float uV,uLine;' });
  const prof = T.prof;
  const roadG = sweep(T, 0, N, 1, i => { const l = -T.wl[i] - .12, r = T.wr[i] + .12, o = []; for (let k = 0; k <= 8; k++) o.push([lerp(l, r, k / 8), 0]); return o; }, (i, lat) => [lat, T.race[i], lat < 0 ? T.wl[i] : T.wr[i]]);
  { const n = roadG.attributes.position.count, p = new Float32Array(n); for (let i = 0; i < n; i++) p[i] = prof[Math.floor(i / 9) % N]; roadG.setAttribute('aP', new THREE.BufferAttribute(p, 1)); }
  add(roadG, roadM, { order: 1 });
  // 연석
  const kerbM = patch(new THREE.MeshStandardMaterial({ roughness: .7, envMapIntensity: .6 }), { color: `float s=vUv2.y;float q=step(.5,fract(s/3.2));float n=texture2D(uNoise,vW.xz/3.).g;vec3 c=mix(vec3(.55,.018,.02),vec3(.66),q)*(.62+.5*n);c*=1.-.35*smoothstep(.5,.8,texture2D(uNoise,vW.xz/11.).r);gWet=uWet*.55;gPud=.25;c*=mix(1.,.62,uWet);diffuseColor.rgb=c;`, rough: 'roughnessFactor=mix(.75,.25,uWet);' }, { vhead: 'varying vec2 vUv2;', vmain: 'vUv2=uv;', fhead: 'varying vec2 vUv2;' });
  for (const sd of [-1, 1]) add(sweep(T, 0, N, 1, i => { if (!T.kerb(i)) return null; const w = sd < 0 ? T.wl[i] : T.wr[i], a = [[w + .02, .006], [w + .3, .035], [w + .75, .06], [w + 1.25, .05], [w + 1.42, -.03]].map(([l, y]) => [sd * l, y]); return sd < 0 ? a.reverse() : a; }), kerbM, { order: 1 });
  // ---------------- 지면 ----------------
  const G = T.grid, mk = new Uint8Array(G.gw * G.gh * 4);
  for (let j = 0; j < G.gh; j++) for (let i = 0; i < G.gw; i++) {
    const q = j * G.gw + i, ix = G.idx[q]; let g = 0, a = 0, d = G.dist[q];
    if (ix >= 0) { const x = G.x0 + (i + .5) * G.cs, z = G.z0 + (j + .5) * G.cs, lat = (x - T.x[ix]) * T.rx[ix] + (z - T.z[ix]) * T.rz[ix], w = lat > 0 ? T.wr[ix] : T.wl[ix], lim = lat > 0 ? T.dr[ix] : T.dl[ix], s = ix * T.ds; for (const zn of T.zones) if (s >= zn[0] && s <= zn[1] && (lat < 0 ? zn[2] : zn[3]) > 15 && d < lim + 2) { if (zn[4] === 'a') a = d > w - 1 ? 1 : 0; else g = d > w + 3.2 ? 1 : 0; } if (d < w) a = 1; }
    mk[4 * q] = g * 255; mk[4 * q + 1] = a * 255; mk[4 * q + 2] = clamp((d - 14) * 6, 0, 255); mk[4 * q + 3] = 255;
  }
  const mask = new THREE.DataTexture(mk, G.gw, G.gh); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
  const gu = { uMask: { value: mask }, uGrass: { value: X.grassT() }, uGrav: { value: X.gravelT() }, uG0: { value: new THREE.Vector4(G.x0, G.z0, 1 / (G.gw * G.cs), 1 / (G.gh * G.cs)) } };
  const groundM = patch(new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .5 }), {
    color: `
 vec2 P=vW.xz;vec4 m=texture2D(uMask,(P-uG0.xy)*uG0.zw);float n1=texture2D(uNoise,P/61.).r,n2=texture2D(uNoise,P/7.).g,n3=texture2D(uNoise,P*1.3).b;float dd=length(cameraPosition-vW);
 vec3 gr=mix(texture2D(uGrass,P/3.1).rgb,texture2D(uGrass,P/17.+.37).rgb,.35+.3*smoothstep(20.,120.,dd));gr*=.62+.75*n1;gr=mix(gr,gr*vec3(1.25,1.08,.7),smoothstep(.5,.85,n2)*.6);
 gr=mix(gr,vec3(.07,.055,.035)*(.6+n2),m.b*.55);
 float e=(n2-.5)*.45+(n3-.5)*.2;float gv=smoothstep(.42,.58,m.r+e),as=smoothstep(.4,.6,m.g+e*.35);
 vec3 gc=texture2D(uGrav,P/2.3).rgb*(.6+.6*n1);vec3 ac=vec3(.13,.132,.138)*(.7+.4*n1)*(.65+.7*n3);
 ${city ? 'gr=vec3(.15,.145,.14)*(.75+.5*n1)*(.8+.4*n3)*(1.-.18*step(.94,fract(P.x/3.))-.18*step(.94,fract(P.y/3.)));' : ''}
 vec3 c=mix(mix(gr,gc,gv),ac,as);${city ? 'float sea=(1.-smoothstep(1.1,1.7,vW.y))*(1.-as);c=mix(c,vec3(.008,.045,.075)*(.8+.5*n2),sea);' : ''}
 gWet=uWet*as;gPud=puddle(P)*uWet*as;c*=mix(1.,mix(.6,mix(.52,.3,gPud),as),uWet);c*=mix(1.,.8,uNight);
 vec3 an=texture2D(uAN,P*.35).xyz*2.-1.;gN=vec3(an.x,0.,an.y)*mix(.5,mix(.3,.04,gPud),as)/(1.+dd*.06);diffuseColor.rgb=c;`, rough: 'roughnessFactor=mix(1.,mix(.95,mix(.45,.12,gPud),gWet),uWet);'
  }, { uniforms: gu, fhead: 'uniform sampler2D uMask,uGrass,uGrav;uniform vec4 uG0;' });
  groundM.polygonOffset = true; groundM.polygonOffsetFactor = 1.5; groundM.polygonOffsetUnits = 8;
  const gx1 = G.x0 + G.gw * G.cs, gz1 = G.z0 + G.gh * G.cs;
  { const near = nearTerrain(T), far = farTerrain(T, near), mesh = d => geo(d.pos, new Array(d.pos.length / 3 * 2).fill(0), d.id); add(mesh(near), groundM); add(mesh(far), groundM, { rs: false }); }
  // ---------------- 방호벽, 펜스 ----------------
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8b8e92, roughness: .9 }), steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: .42, metalness: .75 }), darkM = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .7 });
  const boardM = new THREE.MeshStandardMaterial({ map: X.boardT(CC), roughness: .5, emissive: 0xffffff, emissiveIntensity: 0, side: 2 }); boardM.emissiveMap = boardM.map; const fenceM = new THREE.MeshStandardMaterial({ map: X.fenceT(), transparent: true, depthWrite: false, side: 2, roughness: .5, metalness: .4 });
  const armM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .45, metalness: .6, side: 2, map: X.mk(X.canvas(64, 128, (x) => { const g = x.createLinearGradient(0, 0, 0, 128); for (let k = 0; k < 3; k++) { const a = k / 3; g.addColorStop(a, '#3a3d42'); g.addColorStop(a + .06, '#c4c9ce'); g.addColorStop(a + .15, '#6e7378'); g.addColorStop(a + .24, '#b2b7bc'); g.addColorStop(a + .32, '#2a2c30'); } x.fillStyle = g; x.fillRect(0, 0, 64, 128); }), { srgb: true }) });
  const BW = CC.barriers || [[0, 700], [PIT.in + T.L, T.L], ...CC.corners.map(c => [c.a, c.e])], inB = s => BW.some(b => s >= b[0] && s <= b[1]);
  const q0 = s => s > T.L / 2 ? s - T.L : s;
  const far = (x, z, d) => { const D = (d - .6) ** 2; for (let k = 0; k < N; k += 2) if ((x - T.x[k]) ** 2 + (z - T.z[k]) ** 2 < D) return false; return true; };
  const boards = [], arms = [], fences = [], posts = [];
  // 차가 실제로 갈 수 있는 땅(어느 구간이든 충돌 한계 안쪽)에는 벽을 그리지 않음. 헤어핀처럼 구간이 붙어 있는 곳에서 벽이 도로를 가로지르던 것을 막음
  const cell = new Map(), key = (x, z) => Math.floor(x / 24) * 4096 + Math.floor(z / 24);
  for (let k = 0; k < N; k++) { const q = key(T.x[k], T.z[k]); (cell.get(q) || cell.set(q, []).get(q)).push(k); }
  const open = (x, z, y) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const k of cell.get(key(x + a * 24, z + b * 24)) || []) { const dx = x - T.x[k], dz = z - T.z[k]; if (Math.abs(dx * T.tx[k] + dz * T.tz[k]) > 1.5 || Math.abs(T.y[k] - y) > 4) continue; const lat = dx * T.rx[k] + dz * T.rz[k]; if (Math.abs(lat) < (lat > 0 ? T.dr[k] : T.dl[k]) - 1.2) return true; } return false; };
  const blocks = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5); for (let k = 0; k <= n; k++) { const t = k / n; if (open(lerp(a.x, b.x, t), lerp(a.z, b.z, t), lerp(a.y, b.y, t))) return true; } return false; };
  W.walls = [];
  for (const sd of [-1, 1]) {
    const runs = []; let run = null, last = null;
    for (let i = 0; i <= N; i += 2) {
      const m = i % N, s = m * T.ds, q = q0(s); let d = sd < 0 ? T.dl[m] : T.dr[m], ok = true;
      if (sd > 0 && q > PIT.in - 3 && q < PIT.out + 2) { if (q < PIT.w0 || q > PIT.w1) d = Math.max(T.pitLat(s) + 5.2, d); }
      const x = T.x[m] + T.rx[m] * d * sd, z = T.z[m] + T.rz[m] * d * sd; ok = far(x, z, d); if (!ok) continue;
      const p = { x, z, y: height(x, z) + T.lift[m], s, i: m, b: inB(s), pit: sd > 0 && q > PIT.w0 && q < PIT.w1 };
      if (last && last.pit !== p.pit) { run = null; last = null; } // 피트 입구와 출구는 벽을 끊음
      if (last && Math.hypot(x - last.x, z - last.z) < .5) continue;
      if (open(x, z, p.y)) continue; if (last && blocks(last, p)) { run = null; last = null; }
      if (!run || run.b !== p.b || run.pit !== p.pit || (last && Math.hypot(x - last.x, z - last.z) > 60)) { const nr = { b: p.b, pit: p.pit, pts: [] }; if (last && Math.hypot(x - last.x, z - last.z) <= 60) nr.pts.push(last); runs.push(run = nr); } run.pts.push(p); last = p;
    }
    if (sd > 0) for (const [a, b] of [[PIT.w0 - 3, Math.max(PIT.w0 + 12, PIT.g0 - 27)], [Math.min(PIT.w1 - 12, PIT.g1 + 37), PIT.w1 + 2]]) { const pts = []; for (let q = a; q <= b; q += 4) { const s = mod(q, T.L), o = T.pos(s, T.pitLat(s) + 5.2, {}); pts.push({ ...o, s, b: true, pit: false }); } const e = a < 0 ? pts.length - 1 : 0, q = a < 0 ? b : a, c = T.pos(mod(q, T.L), PIT.garage + 1, {}); a < 0 ? pts.push({ ...c, s: 0 }) : pts.unshift({ ...c, s: 0 }); runs.push({ b: true, pit: false, pts }); }
    for (const r of runs) {
      if (r.pts.length < 2) continue; for (let k = 1; k < r.pts.length; k++) W.walls.push([r.pts[k - 1], r.pts[k]]); let u = 0; const pos = [], uv = [], id = [], fp = [], fu = [], fi = [], h = r.b ? 1.05 : .95;
      r.pts.forEach((p, k) => {
        if (k) u += Math.hypot(p.x - r.pts[k - 1].x, p.z - r.pts[k - 1].z); const b = pos.length / 3, tu = r.b ? -sd * u / 33.6 : u / 2, a = r.pts[Math.max(0, k - 1)], c = r.pts[Math.min(r.pts.length - 1, k + 1)], l = Math.hypot(c.x - a.x, c.z - a.z) || 1, nx = -(c.z - a.z) / l * sd, nz = (c.x - a.x) / l * sd;
        pos.push(p.x, p.y - .1, p.z, p.x, p.y + h, p.z, p.x + nx * .45, p.y + h, p.z + nz * .45, p.x + nx * .45, p.y - .1, p.z + nz * .45); uv.push(tu, 0, tu, 1, tu, .97, tu, .93); if (k) for (let e = 0; e < 3; e++) { const A = b - 4 + e, B = b + e; sd > 0 ? id.push(A, A + 1, B, A + 1, B + 1, B) : id.push(A, B, A + 1, A + 1, B, B + 1); }
        const f = fp.length / 3, fh = r.pit ? 2.6 : 3.9; fp.push(p.x + nx * .5, p.y + h - .1, p.z + nz * .5, p.x + nx * .5, p.y + fh, p.z + nz * .5); fu.push(u / 1.5, 0, u / 1.5, fh / 1.5); if (k) fi.push(f - 2, f - 1, f, f - 1, f + 1, f); if (k % 2 === 0) posts.push([p.x + nx * .55, p.y, p.z + nz * .55, fh]);
      });
      (r.b ? boards : arms).push(geo(pos, uv, id)); fences.push(geo(fp, fu, fi));
    }
  }
  add(mergeGeometries(boards), boardM, { refl: 1, cs: 1 }); add(mergeGeometries(arms), armM, { refl: 1 }); add(mergeGeometries(fences), fenceM, { rs: false, order: 3 });
  const inst = (g, m, list, set, o = {}) => { const e = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Object3D(); list.forEach((p, i) => { M.position.set(0, 0, 0); M.rotation.set(0, 0, 0); M.scale.set(1, 1, 1); set(M, p, i, e); M.updateMatrix(); e.setMatrixAt(i, M.matrix); }); e.castShadow = !!o.cs; e.receiveShadow = !!o.rs; if (o.refl) e.layers.enable(1); e.frustumCulled = false; W.add(e); return e; };
  inst(new THREE.CylinderGeometry(.045, .045, 1, 5).translate(0, .5, 0), steel, posts, (M, p) => { M.position.set(p[0], p[1], p[2]); M.scale.y = p[3]; });
  // ---------------- 조명탑 ----------------
  const poles = []; for (let s = 0, k = 0; s < T.L - 10; s += 21, k++) { const sd = k % 2 ? 1 : -1, m = idx(s) % N, q = q0(s); let d = (sd < 0 ? T.dl[m] : T.dr[m]) + 2.4; if (sd > 0 && q > PIT.in - 5 && q < PIT.out + 5) d = q > PIT.g0 - 15 && q < PIT.g1 + 15 ? PIT.garage + 19 : T.pitLat(s) + 8; const x = T.x[m] + T.rx[m] * d * sd, z = T.z[m] + T.rz[m] * d * sd; if (!far(x, z, Math.min(d, (sd < 0 ? T.dl[m] : T.dr[m]) + 1))) continue; if (CC.tunnel && s > CC.tunnel[0] - 8 && s < CC.tunnel[1] + 8) continue; poles.push({ x, z, y: height(x, z) + T.lift[m], a: Math.atan2(-T.rx[m] * sd, -T.rz[m] * sd), h: d > 40 ? 22 : 15 }); }
  inst(new THREE.CylinderGeometry(.11, .2, 1, 8).translate(0, .5, 0), steel, poles, (M, p) => { M.position.set(p.x, p.y, p.z); M.scale.y = p.h; }, { refl: 1 });
  const headM = new THREE.MeshBasicMaterial({ color: 0xffffff }); W.headM = headM;
  { const cells = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) cells.push(new THREE.BoxGeometry(.62, .5, .1).translate((i - 1.5) * .72, (j - .5) * .62, .1)); const g = mergeGeometries(cells), back = new THREE.BoxGeometry(3.1, 1.4, .14); const set = (M, p) => { M.position.set(p.x, p.y + p.h, p.z); M.rotation.order = 'YXZ'; M.rotation.set(.45, p.a, 0); }; inst(back, darkM, poles, set, { refl: 1 }); inst(g, headM, poles, set, { refl: 1 }); }
  const halo = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(poles.flatMap(p => [p.x + Math.sin(p.a) * .4, p.y + p.h, p.z + Math.cos(p.a) * .4]), 3)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: X.softT() }, k: { value: 0 }, h: { value: 900 } }, vertexShader: 'uniform float h;varying float f;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;f=exp(p.z*.0032)*smoothstep(4.,20.,-p.z);gl_PointSize=min(h*15./-p.z,h*.8);}', fragmentShader: 'uniform sampler2D t;uniform float k;varying float f;void main(){float a=texture2D(t,gl_PointCoord).a;gl_FragColor=vec4(vec3(.8,.9,1.)*a*a*k*f,1.);}' })); halo.frustumCulled = false; halo.renderOrder = 6; W.add(halo); W.halo = halo.material;
  // ---------------- 관중석 ----------------
  const crowd = X.crowdT(), crowdM = new THREE.MeshStandardMaterial({ map: crowd, roughness: .95, emissive: 0xffffff, emissiveMap: crowd, emissiveIntensity: 0 }), roofM = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: .6, side: 2 }), stripM = new THREE.MeshBasicMaterial({ color: 0xffffff }); W.crowdM = crowdM; W.stripM = stripM;
  const redM = new THREE.MeshStandardMaterial({ color: 0x9c1018, roughness: .6 });
  const st = { crowd: [], conc: [], roof: [], strip: [], steel: [], red: [] }, foot = [], P = {}, bx = (w, h, d, x, y, z, m) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); g.applyMatrix4(m); return g; };
  const stand = (s0, s1, sd, off, dep, h, roof) => {
    const a = T.pos(s0, sd * off, {}), b = T.pos(s1, sd * off, {}), dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), y = Math.min(a.y, b.y) - .3, ang = Math.atan2(-dz, dx); // 로컬 x = 진행, z = 바깥쪽(sd)
    const M = new THREE.Matrix4().makeRotationY(ang).setPosition(a.x, y, a.z), o = sd; foot.push([a, b, off, dep, sd]);
    const quad = (p, q, r, t, u, v) => { const g = geo([...p, ...q, ...r, ...t], [0, 0, u, 0, u, v, 0, v], o > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]); g.applyMatrix4(M); return g; };
    st.crowd.push(quad([0, 2.4, o * .3], [L, 2.4, o * .3], [L, h, o * dep], [0, h, o * dep], L / 26, Math.max(1, Math.round(dep / 13))));
    st.conc.push(bx(L, 2.8, .3, L / 2, 1.1, o * .15, M), bx(L, h + 1, .4, L / 2, h / 2, o * (dep + .2), M)); for (const x of [0, L]) { const g = geo([x, 0, 0, x, 2.4, 0, x, h, o * dep, x, 0, o * dep], [0, 0, 0, 1, 1, 1, 1, 0], [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]); g.applyMatrix4(M); st.conc.push(g); }
    st.red.push(bx(L, .5, .12, L / 2, 2.3, -o * .05, M));
    for (let x = 13; x < L; x += 26) st.conc.push(bx(1.2, .5, dep, x, (2.4 + h) / 2 - 1.2, o * dep / 2, M));
    if (roof) { const ry = h + 5.5; const g = bx(L + 2, .35, dep + 4, 0, 0, 0, new THREE.Matrix4().makeRotationX(o * .07)); g.translate(L / 2, ry, o * (dep / 2 - .8)); g.applyMatrix4(M); st.roof.push(g); for (let x = 4; x < L; x += 14) { st.steel.push(bx(.4, ry + 1, .5, x, ry / 2, o * (dep + .8), M), bx(.22, .7, dep + 3, x, ry - .5, o * (dep / 2 - .6), M)); } for (let x = 5; x < L; x += 7) st.strip.push(bx(3.4, .16, .4, x, ry - 1.05, -o * 2, M)); }
  };
  { // 관중석. 설정에 없으면 직선과 몇몇 코너에 자동으로 놓고, 다른 구간과 겹치면 뺌
    let list = CC.stands;
    if (!list) { list = []; for (let a = 15; a < PIT.g1 + 20; a += 120) list.push([a, a + 110, -1, city ? 9 : 17, city ? 9 : 18, city ? 7 : 14, city ? 0 : 1]); CC.corners.forEach((c, i) => { if (i % 2 === 0) { const m = (c.a + c.e) / 2, sd = c.d > 0 ? -1 : 1; list.push([m - 45, m + 45, sd, city ? 9 : 40, 11, 8, 0]); } }); }
    // 관중석은 직선 상자라 헤어핀에서는 양 끝을 이은 선이 도로를 가로지를 수 있음. 실제 자리(지붕 처마 포함)를 확인하고, 걸리면 반으로 나눠 다시 놓음
    const place = (s0, s1, sd, off, dep, h, roof) => {
      const a = T.pos(mod(s0, T.L), sd * off, {}), b = T.pos(mod(s1, T.L), sd * off, {}), dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, ox = -dz / len * sd, oz = dx / len * sd, y = (a.y + b.y) / 2;
      let bad = false; for (let x = 0; x <= len && !bad; x += 3) for (let z = -3; z <= dep + 3; z += 3) if (open(a.x + dx * x / len + ox * z, a.z + dz * x / len + oz * z, y)) { bad = true; break; }
      if (!bad) stand(s0, s1, sd, off, dep, h, roof); else if (s1 - s0 > 40) { const m = (s0 + s1) / 2; place(s0, m, sd, off, dep, h, roof); place(m, s1, sd, off, dep, h, roof); }
    };
    for (const [s0, s1, sd, off, dep, h, roof] of list) { let ok = true; if (!CC.stands) for (let s = s0; s <= s1; s += 6) for (const d of [off, off + dep]) { const o = T.pos(mod(s, T.L), sd * d, {}); if (!far(o.x, o.z, Math.min(off, 9))) ok = false; } if (ok) place(s0, s1, sd, off, dep, h, roof); }
  }
  // ---------------- 피트 ----------------
  const pitM = patch(new THREE.MeshStandardMaterial({ roughness: .9, envMapIntensity: .6 }), { color: `vec2 P=vW.xz;float n1=texture2D(uNoise,P/23.).r,n3=texture2D(uNoise,P*1.7).b;vec3 c=vec3(.13,.132,.137)*(.7+.45*n1)*(.65+.7*n3);gPud=puddle(P)*uWet*.8;gWet=uWet;c*=mix(1.,mix(.55,.32,gPud),uWet);gN=vec3(0.);diffuseColor.rgb=c;`, rough: 'roughnessFactor=mix(.9,.3,uWet);' });
  const i0 = idx(PIT.in), i1 = idx(PIT.out); add(sweep(T, i0, i1, 1, (i, s) => { const p = T.pitLat(mod(s, T.L)), a = Math.max(T.wr[i] + .1, p - 5.4), b = s > PIT.g0 - 25 && s < PIT.g1 + 35 ? PIT.garage + .5 : p + 5; return b - a < .5 ? null : [[a, .012], [(a + b) / 2, .012], [b, .012]]; }), pitM, { order: 1 });
  const lineM = new THREE.MeshStandardMaterial({ color: 0xc8c8c8, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), strip = (a, b, l, w, m = lineM) => add(sweep(T, idx(a), idx(b), 1, (i, s) => { const c = typeof l === 'function' ? l(mod(s, T.L)) : l; return [[c - w / 2, .02], [c + w / 2, .02]]; }), m, { order: 2 });
  strip(PIT.w0 + 15, PIT.w1 - 8, PIT.lane - 4, .15); strip(PIT.g0 - 15, PIT.g1 + 25, PIT.box - 2, .15); strip(PIT.in + 15, PIT.w0 - 5, s => T.pitLat(s) - 2.6, .15);
  const cross = (s, l0, l1, w = .3) => add(sweep(T, idx(s), idx(s) + 1, 1, (i, q) => [[l0, .021], [l1, .021]]), lineM, { order: 2 }).scale.set(1, 1, 1); cross(PIT.limIn, PIT.lane - 4, PIT.lane + 4); cross(PIT.limOut, PIT.lane - 4, PIT.lane + 4);
  { // 그리드 박스
    const p = [], u = [], id = []; const q = (s0, s1, l0, l1) => { const b = p.length / 3; for (const [s, l] of [[s0, l0], [s0, l1], [s1, l1], [s1, l0]]) { const o = T.pos(s, l, {}); p.push(o.x, o.y + .013, o.z); u.push(0, 0); } id.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    for (let i = 0; i < 22; i++) { const s = START_S - 1 - i * 8, l = i % 2 ? 3 : -3; q(s - .18, s, l - 1.35, l + 1.35); q(s - 2.2, s, l - 1.35, l - 1.2); q(s - 2.2, s, l + 1.2, l + 1.35); } const g = geo(p, u, id); add(g, lineM, { order: 2 });
  }
  const mm0 = (l, m) => add(mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g)), m, { refl: 1 });
  { // 피트 건물
    // 피트 길이 휘어 있어도 도로를 침범하지 않게, 건물을 직선 상자가 아니라 트랙을 따라 휘어서 지음 (x=진행 방향 거리, z=바깥쪽)
    const L = PIT.g1 - PIT.g0, nb = Math.floor(L / 8), o1 = {}, o2 = {};
    const warp = v => { const s = mod(PIT.g0 + v.x, T.L), o = T.pos(s, PIT.garage + v.z, o1), y = T.pos(s, PIT.garage, o2).y + v.y; return v.set(o.x, y, o.z); };
    const bend = g => { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { warp(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
    const pbx = (w, h, d, x, y, z) => bend(new THREE.BoxGeometry(w, h, d, Math.max(1, Math.ceil(w / 6))).translate(x, y, z));
    const band = (y0, z0, y1, z1, u, v0, v1) => { const n = Math.ceil(L / 6), pos = [], uv = [], id = []; for (let i = 0; i <= n; i++) { const t = i / n; pos.push(t * L, y0, z0, t * L, y1, z1); uv.push(t * u, v0, t * u, v1); if (i) { const q = i * 2 - 2; id.push(q, q + 3, q + 2, q, q + 1, q + 3); } } return bend(geo(pos, uv, id)); };
    const fac = X.mk(X.canvas(2048, 512, (x) => { const TC = ['#c8000f', '#ff7a00', '#00c7b1', '#14204a', '#0b3fd1', '#00594f', '#1161d8', '#dfe3ec', '#c4122a', '#8d9298', '#2a2c31']; x.fillStyle = '#d5d7da'; x.fillRect(0, 0, 2048, 512); for (let i = 0; i < 8; i++) { const X0 = i * 256; x.fillStyle = '#22252a'; x.fillRect(X0 + 14, 290, 228, 222); const g = x.createLinearGradient(0, 300, 0, 512); g.addColorStop(0, '#e9edf2'); g.addColorStop(.2, '#8b9098'); g.addColorStop(1, '#3a3d44'); x.fillStyle = g; x.fillRect(X0 + 24, 304, 208, 208); x.fillStyle = TC[i]; x.fillRect(X0 + 24, 330, 208, 44); x.fillStyle = 'rgba(20,20,24,.75)'; x.fillRect(X0 + 40, 420, 60, 92); x.fillRect(X0 + 160, 400, 56, 112); x.fillStyle = TC[i]; x.fillRect(X0 + 14, 262, 228, 24); x.fillStyle = '#101820'; x.fillRect(X0 + 6, 120, 244, 118); for (let k = 0; k < 5; k++) { x.fillStyle = ['#40586b', '#2c3e4d', '#6b7f8d', '#ffdca0'][(X.rnd() * 4) | 0]; x.fillRect(X0 + 10 + k * 48, 126, 44, 106); } x.fillStyle = '#101820'; x.fillRect(X0 + 6, 20, 244, 78); for (let k = 0; k < 5; k++) { x.fillStyle = ['#34495a', '#25343f', '#ffe2ae'][(X.rnd() * 3) | 0]; x.fillRect(X0 + 10 + k * 48, 26, 44, 66); } } }), { srgb: true });
    const fm = new THREE.MeshStandardMaterial({ map: fac, roughness: .45, metalness: .1, emissive: 0xffffff, emissiveMap: fac, emissiveIntensity: 0 }); W.facM = fm;
    add(band(4.75, 0, 11, 0, nb / 8, .435, 1), fm, { refl: 1 });
    // 안이 들여다보이는 차고
    const atlas = X.mk(X.canvas(2048, 1536, x => TEAMS.forEach((t, i) => { const X0 = (i % 4) * 512, Y0 = (i >> 2) * 512; x.save(); x.beginPath(); x.rect(X0, Y0, 512, 512); x.clip(); x.translate(X0, Y0); x.fillStyle = '#e4e7eb'; x.fillRect(0, 0, 512, 512); x.fillStyle = t.c1; x.fillRect(0, 0, 512, 210); x.fillStyle = t.c2; x.fillRect(0, 210, 512, 10); x.fillStyle = t.t1 || '#fff'; x.font = 'italic 800 84px "Barlow Condensed","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t.name, 256, 112, 470); for (let k = 0; k < 4; k++) { x.fillStyle = '#0c1016'; x.fillRect(28 + k * 118, 240, 102, 66); x.strokeStyle = ['#4ad07a', '#ffb02e', '#4aa8ff', '#ff5050'][k]; x.lineWidth = 2; x.beginPath(); for (let q = 0; q < 24; q++) x.lineTo(33 + k * 118 + q * 4, 274 + Math.sin(q * .8 + k) * 13 * X.rnd()); x.stroke(); } x.fillStyle = '#2b2f36'; x.fillRect(20, 330, 472, 150); for (let k = 0; k < 8; k++) for (let q = 0; q < 4; q++) { x.fillStyle = k % 3 ? '#3b414a' : t.c1; x.fillRect(26 + k * 58, 336 + q * 36, 52, 30); x.fillStyle = '#aab0b8'; x.fillRect(42 + k * 58, 348 + q * 36, 20, 4); } x.restore(); })), { srgb: true, wrap: false }), gm = new THREE.MeshStandardMaterial({ map: atlas, roughness: .6, emissive: 0xffffff, emissiveMap: atlas, emissiveIntensity: .3 }); W.garM = gm;
    const wallM = new THREE.MeshStandardMaterial({ color: 0xd9dce0, roughness: .55, side: 2, emissive: 0x9aa2ad, emissiveIntensity: .3 }); W.garW = wallM; const backs = [], inn = [], tyres = [];
    for (let i = 0; i < nb; i++) { const x0 = i * L / nb, w = L / nb, sx = PIT.g0 + x0 + w / 2, ti = clamp(Math.floor((sx - PIT.box0 + PIT.step / 2) / PIT.step), 0, 10), u0 = (ti % 4) / 4 + .002, v0 = 1 - ((ti >> 2) + 1) / 3 + .002, D = 8.5, q = geo([x0 + .3, 0, D, x0 + w - .3, 0, D, x0 + w - .3, 4.7, D, x0 + .3, 4.7, D], [u0, v0, u0 + .246, v0, u0 + .246, v0 + .33, u0, v0 + .33], [0, 2, 1, 0, 3, 2]); backs.push(bend(q)); inn.push(pbx(.3, 4.8, D, x0 + .15, 2.4, D / 2), pbx(w, .1, D, x0 + w / 2, 4.75, D / 2)); st.strip.push(pbx(w - 2, .06, .16, x0 + w / 2, 4.66, 2.2), pbx(w - 2, .06, .16, x0 + w / 2, 4.66, 5.6)); st.conc.push(pbx(.5, 4.8, .5, x0 + .05, 2.4, .05)); for (let k = 0; k < 3; k++) if (X.rnd() < .8) tyres.push([x0 + 1 + X.rnd() * (w - 2), 1 + (X.rnd() * 3 | 0), 5.4 + X.rnd() * 2.2]); }
    add(pbx(L - .4, .3, 8.6, L / 2, -.09, 4.35), new THREE.MeshStandardMaterial({ color: 0x565b63, roughness: .28 }), { refl: 1 }); mm0(backs, gm); mm0(inn, wallM); { const tl = tyres.flatMap(([x, n, z]) => Array.from({ length: n + 1 }, (_, k) => warp(new THREE.Vector3(x, .2 + k * .39, z)))); inst(new THREE.CylinderGeometry(.355, .355, .36, 18), new THREE.MeshStandardMaterial({ color: 0x141416, roughness: .8 }), tl, (m, p) => m.position.copy(p)); inst(new THREE.TorusGeometry(.3, .012, 6, 24).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffd21f }), tl, (m, p) => m.position.copy(p).add(new THREE.Vector3(0, .182, 0))); }
    // 피트 박스 표시
    { const p = [], u = [], id = [], q = (s0, s1, l0, l1) => { const b = p.length / 3; for (const [s, l] of [[s0, l0], [s0, l1], [s1, l1], [s1, l0]]) { const o = T.pos(s, l, {}); p.push(o.x, o.y + .026, o.z); u.push(0, 0); } id.push(b, b + 1, b + 2, b, b + 2, b + 3); }; for (let k = 0; k < 11; k++) { const s = PIT.box0 + k * PIT.step, c = PIT.box + 1.2, hl = Math.min(6, PIT.step * .42); q(s + 3.2, s + 3.35, c - 1.6, c + 1.6); for (const z of [-1.7, 1.7]) for (const e of [-1, 1]) { q(s + z - .5, s + z + .5, c + e * 1.12 - .05, c + e * 1.12 + .05); q(s + z - .55, s + z - .45, c + e * .5, c + e * 1.12); } q(s - hl, s + hl, c - 2.1, c - 2); } add(geo(p, u, id), new THREE.MeshStandardMaterial({ color: 0xe8c21a, roughness: .6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { order: 2 }); }
    st.conc.push(pbx(L, 6.2, 15, L / 2, 7.9, 7.6), pbx(L, 11, 6, L / 2, 5.5, 12), pbx(.4, 11, 15, .2, 5.5, 7.6), pbx(.4, 11, 15, L - .2, 5.5, 7.6)); st.roof.push(pbx(L + 4, .4, 21, L / 2, 14.4, 6)); st.crowd.push(band(11.6, 1, 13.2, 8, L / 26, 0, .3)); st.conc.push(pbx(L, 1, .2, L / 2, 11.4, .1)); for (let x = 2; x < L; x += 12) st.steel.push(pbx(.3, 3.4, .3, x, 12.7, 1), pbx(.3, 3.4, .3, x, 12.7, 13)); for (let x = 4; x < L; x += 8) st.strip.push(pbx(5, .14, .3, x, 14, -3.4), pbx(5.4, .1, .24, x, 5.1, -.35));
    // 피트월 스탠드
    for (let k = 0; k < 11; k++) { const s = PIT.box0 + 6 + k * PIT.step * .9, c = T.pos(s, PIT.wall + 1.7, {}), A = -Math.atan2(T.at(T.tz, s), T.at(T.tx, s)), m = new THREE.Matrix4().makeRotationY(A).setPosition(c.x, c.y, c.z); st.steel.push(bx(6, .15, 1.6, 0, 2.6, 0, m)); st.conc.push(bx(5, 1, .9, 0, .5, .2, m)); st.strip.push(bx(4.4, .5, .05, 0, 1.7, -.25, m)); }
  }
  const mm = (l, m, o) => l.length && add(mergeGeometries(l.map(g => { g = g.index ? g.toNonIndexed() : g; return g; })), m, o);
  mm(st.crowd, crowdM, { refl: 1 }); mm(st.conc, concrete, { refl: 1 }); mm(st.roof, roofM, { refl: 1 }); mm(st.strip, stripM, { refl: 1 }); mm(st.steel, steel, {}); mm(st.red, redM, { refl: 1 });
  // ---------------- 출발 신호, 다리, 제동 표지판 ----------------
  const frame = s => { const c = T.pos(s, 0, {}); return new THREE.Matrix4().makeRotationY(-Math.atan2(T.at(T.tz, s), T.at(T.tx, s)) - Math.PI / 2).setPosition(c.x, c.y, c.z); }; // 로컬 x=오른쪽, -z=진행
  const sign = (t, w, h, bg, fg, px) => X.mk(X.canvas(1024, Math.round(1024 * h / w), (x, W2, H2) => { x.fillStyle = bg; x.fillRect(0, 0, W2, H2); x.fillStyle = fg; x.font = `italic 800 ${px}px "Barlow Condensed","Arial Narrow",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, W2 / 2, H2 / 2 + px * .05); }), { srgb: true, wrap: false });
  const lamps = []; W.lamps = lamps;
  {
    const M = frame(START_S + 9), y = 6.4, g = []; for (const s of [-1, 1]) { g.push(bx(.35, 8, .35, s * 8.1, 4, 0, M), bx(.35, 8, .35, s * 8.1, 4, 1.2, M)); for (let k = 0; k < 6; k++) g.push(bx(.08, .08, 1.2, s * 8.1, .8 + k * 1.3, .6, M)); } g.push(bx(16.4, .25, .25, 0, 7.7, 0, M), bx(16.4, .25, .25, 0, 7.7, 1.2, M), bx(16.4, .2, .2, 0, 6.3, 1.2, M)); for (let k = 0; k < 14; k++) g.push(bx(.08, 1.4, .08, -7.6 + k * 1.17, 7, 1.2, M)); mm(g, darkM, { refl: 1, cs: 1 });
    const t = new THREE.MeshStandardMaterial({ map: sign(`FORMULA 1  ${CC.gp} 2026`, 13, 1.1, '#b8000d', '#fff', 62), roughness: .5 }); t.emissive = C('#fff'); t.emissiveMap = t.map; t.emissiveIntensity = .15; W.signM = t; const pg = new THREE.PlaneGeometry(13, 1.1); pg.translate(0, 8.55, 1.35); pg.applyMatrix4(M); add(pg, t, { refl: 1 });
    const bk = []; for (let i = 0; i < 5; i++) { bk.push(bx(.62, 1.5, .2, (i - 2) * .82, 5.55, 1.3, M)); const lm = new THREE.MeshBasicMaterial({ color: 0x180404 }); lamps.push(lm); const c = [.32, -.32].map(o => { const q = new THREE.CircleGeometry(.23, 20); q.translate((i - 2) * .82, 5.55 + o, 1.41); q.applyMatrix4(M); return q; }); add(mergeGeometries(c), lm, { refl: 1 }); } mm(bk, darkM, { refl: 1 });
  }
  const gates = CC.gates || [[T.L * .28, CC.title], [T.L * .78, 'FORMULA 1'], [T.L * .56, CC.venue]].filter(([s]) => !city && !(CC.bridge && Math.abs(s - CC.bridge) < 300));
  for (const [gi, [s, t]] of gates.entries()) { const bg = ['#c8000f', '#0f1115', '#0b5c34'][gi % 3], fg = '#fff'; const M = frame(s), g = []; for (const e of [-1, 1]) g.push(bx(1, 6.4, 1.6, e * 13, 3, 0, M)); g.push(bx(28, .5, 2.6, 0, 6.2, 0, M)); mm(g, concrete, { refl: 1, cs: 1 }); for (const f of [1, -1]) { const p = new THREE.PlaneGeometry(26, 1.9); if (f < 0) p.rotateY(Math.PI); p.translate(0, 7.1, f * 1.35); p.applyMatrix4(M); const mt = new THREE.MeshStandardMaterial({ map: sign(t, 26, 1.9, bg, fg, 66), roughness: .5 }); mt.emissive = C('#fff'); mt.emissiveMap = mt.map; mt.emissiveIntensity = .12; add(p, mt, { refl: 1 }); } }
  for (const z of DRS) { for (const [s, t] of [[z.det, 'DRS 감지'], [z.on, 'DRS']]) { add(sweep(T, idx(s), idx(s) + 1, 1, (i) => [[-T.wl[i], .016], [T.wr[i], .016]]), new THREE.MeshStandardMaterial({ color: t === 'DRS' ? 0x26c06a : 0xe8c21a, roughness: .7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { order: 2 }); const m = idx(s) % N, M = frame(s); for (const sd of [-1, 1]) { const l = sd * Math.max((sd < 0 ? T.dl[m] : T.dr[m]) - .9, (sd < 0 ? T.wl[m] : T.wr[m]) + 1.4), mt = new THREE.MeshStandardMaterial({ map: sign(t, 2, 1.1, '#0b7a3b', '#fff', t === 'DRS' ? 420 : 230), roughness: .5, emissive: 0xffffff, emissiveIntensity: .2 }); mt.emissiveMap = mt.map; add(bx(2, 1.1, .1, l, 2.1, 0, M), mt); add(bx(.1, 1.6, .1, l, .8, 0, M), steel); } } }
  if (CC.banking) { // 옛 뱅크 트랙의 고가 (몬차의 상징)
    const M = frame(CC.banking), g = []; const m2 = M.clone().multiply(new THREE.Matrix4().makeRotationY(.5)); for (let k = -9; k <= 9; k++) { if (Math.abs(k) < 2) continue; g.push(bx(1.1, 6.2 + Math.abs(k) * .1, 11, k * 7.5, 3, 0, m2)); } const d = new THREE.BoxGeometry(150, 1, 13, 1, 1, 1); d.rotateX(-.22); d.translate(0, 7.2, 0); d.applyMatrix4(m2); g.push(d); g.push(bx(150, 1.1, .3, 0, 9.4, -6.2, m2), bx(150, 1.1, .3, 0, 6.6, 6.3, m2)); mm(g, concrete, { refl: 1, cs: 1 }); }
  for (const s0 of CC.brakes) for (const d of [150, 100, 50]) { const s = s0 - d, sd = -1, m = idx(s), M = frame(s), l = sd * (T.dl[m] - 1); const p = bx(1.1, 1.3, .1, l, 1.9, 0, M); const mt = new THREE.MeshStandardMaterial({ map: sign(String(d), 1, 1.2, '#f4f4f0', '#111', 480), roughness: .5, emissive: 0xffffff, emissiveIntensity: .12 }); mt.emissiveMap = mt.map; add(p, mt); add(bx(.1, 1.3, .1, l, .6, 0, M), steel); }
  // ---------------- 나무 ----------------
  const kinds = [0, 1, 2].map(k => { const m = new THREE.MeshLambertMaterial({ map: X.treeT(k), alphaTest: .42, side: 2 }); return m; }); W.treeM = kinds;
  const tg = (() => { const a = new THREE.PlaneGeometry(1, 1).translate(0, .48, 0), b = a.clone().rotateY(Math.PI / 2), g = mergeGeometries([a, b]), n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < n.count; i++) { const v = new THREE.Vector3(p.getX(i) * .9, .55 + (p.getY(i) - .5) * .7, p.getZ(i) * .9).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; })();
  X.reseed(99); const tl = [[], [], []]; const inFoot = (x, z) => foot.some(([a, b, , dep]) => { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), u = ((x - a.x) * dx + (z - a.z) * dz) / L, v = Math.abs((x - a.x) * -dz + (z - a.z) * dx) / L; return u > -8 && u < L + 8 && v < dep + 8; });
  for (let z = G.z0; z < gz1; z += 8.5) for (let x = G.x0; x < gx1; x += 8.5) {
    const X1 = x + X.rnd() * 7, Z1 = z + X.rnd() * 7, a = Math.floor((X1 - G.x0) / G.cs), b = Math.floor((Z1 - G.z0) / G.cs), q = b * G.gw + a, r = X.rnd(), kd = X.rnd(), sc = X.rnd(); if (a < 0 || b < 0 || a >= G.gw || b >= G.gh) continue; const d = G.dist[q], ix = G.idx[q];
    if (city) continue; if (ix < 0) { if (r < .1) tl[kd < .5 ? 0 : 2].push([X1, Z1, 15 + sc * 8, kd * 9]); continue; }
    const lat = (X1 - T.x[ix]) * T.rx[ix] + (Z1 - T.z[ix]) * T.rz[ix], lim = lat > 0 ? T.dr[ix] : T.dl[ix], s = q0(ix * T.ds); if (d < lim + 9 || inFoot(X1, Z1)) continue; if (lat > 0 && s > PIT.in - 5 && s < PIT.out + 10 && d < PIT.garage + 36) continue; if (lat < 0 && s > PIT.in - 35 && s < PIT.g1 + 60 && d < (city ? 24 : 50)) continue; const dens = d < lim + 36 ? .8 : .42; if (r > dens) continue;
    tl[kd < .45 ? 0 : kd < .7 ? 1 : 2].push([X1, Z1, 12 + sc * 10, kd * 9]);
  }
  if (city) { // 건물: 도로에서 떨어진 땅에 격자로
    const win = X.mk(X.canvas(256, 512, x => { x.fillStyle = '#d8cbb4'; x.fillRect(0, 0, 256, 512); for (let j = 0; j < 16; j++) for (let i = 0; i < 6; i++) { x.fillStyle = X.rnd() < .25 ? '#ffd998' : '#3a4753'; x.fillRect(12 + i * 41, 10 + j * 31, 22, 20); } }), { srgb: true }), lit = X.mk(X.canvas(256, 512, x => { x.fillStyle = '#000'; x.fillRect(0, 0, 256, 512); for (let j = 0; j < 16; j++) for (let i = 0; i < 6; i++) if (X.rnd() < .3) { x.fillStyle = '#ffcf80'; x.fillRect(12 + i * 41, 10 + j * 31, 22, 20); } }), { srgb: true });
    const bm = new THREE.MeshStandardMaterial({ map: win, roughness: .8, emissive: 0xffffff, emissiveMap: lit, emissiveIntensity: 0 }); W.facM2 = bm; const bl = [];
    for (let z = G.z0; z < gz1; z += 26) for (let x = G.x0; x < gx1; x += 26) {
      const X1 = x + X.rnd() * 8, Z1 = z + X.rnd() * 8, a = Math.floor((X1 - G.x0) / G.cs), b = Math.floor((Z1 - G.z0) / G.cs), r = X.rnd(), sc = X.rnd(), rot = X.rnd(); if (a < 0 || b < 0 || a >= G.gw || b >= G.gh || height(X1, Z1) < 2.4) continue; const q = b * G.gw + a, d = G.dist[q], ix = G.idx[q]; let ang = rot;
      if (ix >= 0) { const s = q0(ix * T.ds), lim = Math.max(T.dl[ix], T.dr[ix]); if (d < lim + 17 || inFoot(X1, Z1) || (s > PIT.in - 20 && s < PIT.out + 20 && d < 70)) continue; ang = Math.atan2(T.tx[ix], T.tz[ix]); }
      if (r < .8) bl.push([X1, Z1, 13 + sc * 9, 9 + sc * sc * 30, ang]);
    }
    inst(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), bm, bl, (M, p, i, e) => { M.position.set(p[0], height(p[0], p[1]) - 2, p[1]); M.rotation.y = p[4]; M.scale.set(p[2], p[3], p[2] * .9); const v = .65 + X.rnd() * .45; e.setColorAt(i, new THREE.Color(v, v * (.9 + X.rnd() * .1), v * (.82 + X.rnd() * .18))); }, { refl: 1 });
  }
  if (CC.tunnel) { // 터널 (지붕과 바다 쪽 기둥, 조명)
    const [a, b] = CC.tunnel, roof = new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: .8, side: 2 }), lampM = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
    add(sweep(T, idx(a), idx(b), 1, i => [[-T.dl[i] - .6, 0], [-T.dl[i] - .6, 6.2], [0, 6.6], [T.dr[i] + .6, 6.2], [T.dr[i] + .6, 0]]), roof, { refl: 1, cs: 0, rs: false });
    for (const sd of [-1, 1]) add(sweep(T, idx(a), idx(b), 1, i => { const l = sd * ((sd < 0 ? T.dl[i] : T.dr[i]) - .2); return [[l - .15, 4.9], [l + .15, 4.9]]; }), lampM, { refl: 1, rs: false });
  }
  if (CC.bridge) { // 입체 교차: 경사면 옆 흙벽과 다리 상판
    const soil = new THREE.MeshStandardMaterial({ color: 0x6d6f6a, roughness: .95, side: 2 }), gap = i => Math.abs(mod(i * T.ds - CC.bridge + T.L / 2, T.L) - T.L / 2);
    for (const sd of [-1, 1]) add(sweep(T, idx(CC.bridge - 245), idx(CC.bridge + 245), 1, i => { const h = T.lift[i]; if (h < .15) return null; const w = sd * ((sd < 0 ? T.dl[i] : T.dr[i]) + .5); const x = T.x[i] + T.rx[i] * w, z = T.z[i] + T.rz[i] * w; return [[w, gap(i) < 16 || open(x, z, height(x, z)) ? -.9 : -h], [w, 0]]; /* 아래 도로 위를 지나는 곳은 흙벽 대신 얇은 상판 */ }), soil, { refl: 1 });
    add(sweep(T, idx(CC.bridge - 245), idx(CC.bridge + 245), 1, i => T.lift[i] < .15 ? null : [[-T.dl[i] - .5, -.05], [-T.wl[i], -.02], [T.wr[i], -.02], [T.dr[i] + .5, -.05]]), soil, { order: 0 });
  }
  W.trees = tl.map((l, k) => { for (let i = l.length - 1; i > 0; i--) { const j = (X.rnd() * (i + 1)) | 0;[l[i], l[j]] = [l[j], l[i]]; } return inst(tg, kinds[k], l, (M, p, i, e) => { M.position.set(p[0], height(p[0], p[1]) - .2, p[1]); M.rotation.y = p[3]; M.scale.set(p[2] * (k === 1 ? .62 : .95), p[2] * (k === 1 ? 1.2 : 1), p[2] * (k === 1 ? .62 : .95)); const v = .72 + X.rnd() * .5; e.setColorAt(i, new THREE.Color(v, v, v * .9)); }, { refl: 1 }); });
  W.boardM = boardM; W.fenceM = fenceM;
  // ---------------- 하늘, 조명 ----------------
  const skyU = { zen: { value: C(0) }, hor: { value: C(0) }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: C(0) }, cl: { value: .5 }, clC: { value: C('#fff') }, clD: { value: C('#888') }, uNoise: U.uNoise, uTime: U.uTime };
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: `varying vec3 d;uniform vec3 zen,hor,sun,sunC,clC,clD;uniform float cl,uTime;uniform sampler2D uNoise;
float f(vec2 p){return texture2D(uNoise,p).r*.62+texture2D(uNoise,p*3.1+.2).g*.28+texture2D(uNoise,p*9.7).r*.1;}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,zen,pow(y,.42));float s=max(dot(v,sun),0.);c+=sunC*(pow(s,900.)*14.+pow(s,24.)*.16+pow(s,5.)*.1);
if(v.y>0.){vec2 p=v.xz/(v.y+.14)*.075+uTime*.0004;float n=f(p),n2=f(p+sun.xz*.012);float a=smoothstep(1.-cl,1.-cl+.24,n)*smoothstep(0.,.16,v.y);float l=clamp(.55+(n-n2)*5.,0.,1.);c=mix(c,mix(clD,clC,l)+sunC*pow(s,8.)*.35,a*.92);}gl_FragColor=vec4(c,1.);}` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), skyM); sky.frustumCulled = false; sky.renderOrder = -10; sky.layers.enable(1); W.add(sky);
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); W.add(sun, sun.target, hemi); sun.layers.enable(1); hemi.layers.enable(1);
  const PR = {
    'day0': { zen: ['#1f5cad', .62], hor: ['#a9c8e6', .95], cl: .5, clC: ['#fff', 1.25], clD: ['#8d9bad', .8], sun: [.55, .62, .35], sunC: ['#fff1d8', 1], L: ['#fff0da', 3.6], H: ['#a9c9f2', '#58603f', 1.15], fog: ['#a9bfd6', .00055], ex: .86 },
    'day1': { zen: ['#7d8791', .5], hor: ['#a4abb1', .62], cl: .86, clC: ['#a9b0b6', .75], clD: ['#5d656d', .6], sun: [.3, .8, .2], sunC: ['#000', 0], L: ['#cfd9e4', .8], H: ['#b9c6d4', '#4a4f4c', 1.25], fog: ['#959da4', .0036], ex: 1.05 },
    'dusk0': { zen: ['#27355f', .42], hor: ['#ff9a52', .95], cl: .56, clC: ['#ffb277', 1.0], clD: ['#59405c', .55], sun: [-.86, .17, .3], sunC: ['#ff9e4d', 1.3], L: ['#ff9d56', 3.6], H: ['#8a8fc0', '#5a4532', .7], fog: ['#c98a66', .0008], ex: .95 },
    'dusk1': { zen: ['#2f3544', .4], hor: ['#8b7274', .5], cl: .85, clC: ['#7d6d75', .55], clD: ['#2e323e', .5], sun: [-.7, .35, .3], sunC: ['#ff8c4a', .15], L: ['#d9b7a0', .8], H: ['#8890a6', '#3a3735', .8], fog: ['#6b6166', .004], ex: 1.1 },
    'night0': { zen: ['#04060d', .6], hor: ['#1a2334', .5], cl: .42, clC: ['#1d2636', .28], clD: ['#0a0d15', .3], sun: [.28, .9, .22], sunC: ['#000', 0], L: ['#e3edff', 2.1], H: ['#7f93b8', '#22252a', .42], fog: ['#0c111a', .0009], ex: 1.0, n: 1 },
    'night1': { zen: ['#05070c', .6], hor: ['#2a3342', .52], cl: .85, clC: ['#232b38', .34], clD: ['#0b0e15', .35], sun: [.28, .9, .22], sunC: ['#000', 0], L: ['#dbe8ff', 1.45], H: ['#8398bc', '#1c1f24', .4], fog: ['#1a212c', .0034], ex: 1.05, n: 1 }
  };
  const pm = new THREE.PMREMGenerator(renderer);
  W.setEnv = (scene, time, wet, force) => {
    const A = PR[time + 0], B = PR[time + 1], w = clamp(+wet, 0, 1), n = A.n ? 1 : 0, col = (a, b) => new THREE.Color(a[0]).multiplyScalar(a[1] ?? 1).lerp(new THREE.Color(b[0]).multiplyScalar(b[1] ?? 1), w), S = (u, k) => skyU[u].value.copy(col(A[k], B[k]));
    S('zen', 'zen'); S('hor', 'hor'); S('clC', 'clC'); S('clD', 'clD'); S('sunC', 'sunC'); skyU.cl.value = lerp(A.cl, B.cl, w); skyU.sun.value.set(...A.sun).lerp(new THREE.Vector3(...B.sun), w).normalize(); const p = { H: [0, new THREE.Color(A.H[1]).lerp(new THREE.Color(B.H[1]), w)] };
    sun.color.set(A.L[0]).lerp(new THREE.Color(B.L[0]), w); sun.intensity = lerp(A.L[1], B.L[1], w); hemi.color.set(A.H[0]).lerp(new THREE.Color(B.H[0]), w); hemi.groundColor.copy(p.H[1]); hemi.intensity = lerp(A.H[2], B.H[2], w); if (!scene.fog) scene.fog = new THREE.FogExp2(0, 0); scene.fog.color.copy(col([A.fog[0], n ? 1 : .9], [B.fog[0], n ? 1 : .9])); scene.fog.density = lerp(A.fog[1], B.fog[1], w); W.sunDir = skyU.sun.value.clone(); W.exposure = lerp(A.ex, B.ex, w); W.night = n; W.time = time;
    U.uNight.value = n; const dk = time === 'dusk', mixc = (m, a, b) => m.color.set(a).lerp(new THREE.Color(b), w), hv = n ? [26, 27.5, 30] : dk ? [9, 9, 9] : [lerp(.5, 3, w), lerp(.52, 3, w), lerp(.55, 3.1, w)]; headM.color.setRGB(...hv); stripM.color.setRGB(...(n ? [11, 11.4, 12] : dk ? [5, 4.8, 4.2] : [1.6, 1.6, 1.6])); W.halo.uniforms.k.value = n ? lerp(.13, .4, w) : dk ? .08 : 0; crowdM.emissiveIntensity = n ? .16 : 0; crowdM.color.setScalar(n ? .5 : .8); W.facM.emissiveIntensity = n ? .75 : dk ? .35 : .1; if (W.facM2) W.facM2.emissiveIntensity = n ? .9 : dk ? .4 : 0; W.garM.emissiveIntensity = n ? .55 : .4; W.garW.emissiveIntensity = n ? .42 : .5; boardM.emissiveIntensity = n ? .12 : 0; kinds.forEach(m => n ? mixc(m, '#3a4440', '#3c464e') : mixc(m, dk ? '#c9b49a' : '#b9b7a2', '#8f968c'));
    if (!force && W.envW !== undefined && W.envT === time && Math.abs(W.envW - w) < .24 && !(w === 0 && W.envW > .02) && !(w === 1 && W.envW < .98)) return; W.envW = w; W.envT = time;
    const es = new THREE.Scene(), sk = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), skyM); es.add(sk); const gd = new THREE.Mesh(new THREE.CircleGeometry(49, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.H[1].clone().multiplyScalar(n ? .18 : .5) })); gd.position.y = -1; es.add(gd);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 9, 32, 1, true), new THREE.MeshBasicMaterial({ color: C(n ? '#0a0d10' : '#2c3626', n ? 1 : .6), side: 2 })); tr.position.y = 2; es.add(tr);
    if (n || dk) for (const x of [-9, 9]) for (let i = -5; i <= 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, .5, 1.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1.03, 1.1).multiplyScalar(n ? 34 : 9) })); b.position.set(x, 8, i * 5.5); es.add(b); }
    if (W.envRT) W.envRT.dispose(); W.envRT = pm.fromScene(es, .008, .1, 200); es.traverse(o => { o.geometry?.dispose(); if (o.material && o.material !== skyM) o.material.dispose(); }); scene.environment = W.envRT.texture; scene.environmentIntensity = n ? .8 : lerp(.75, .9, w);
  };
  W.follow = (p) => { const c = 38 / 1024; sun.target.position.set(Math.round(p.x / c) * c, p.y, Math.round(p.z / c) * c); sun.position.copy(sun.target.position).addScaledVector(W.sunDir, 90); };
  W.setLights = n => lamps.forEach((m, i) => m.color.setRGB(...(i < n ? [22, .5, .3] : [.09, .015, .01])));
  W.sky = sky; W.sun = sun;
  W.dispose = () => { const seen = new Set(); for (const t of [U.uNoise.value, U.uAN.value, gu.uMask.value, gu.uGrass.value, gu.uGrav.value, halo.material.uniforms.t.value]) t?.dispose(); /* 셰이더에만 연결한 텍스처 */ W.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material || [])) if (!seen.has(m)) { seen.add(m); for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } }); W.envRT?.dispose(); pm.dispose(); sun.shadow.map?.dispose(); };
  return W;
}
