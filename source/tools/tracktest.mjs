// 서킷별 점검: 자동 주행 완주, AI 레이스, 피트, 피트 경로와 방호벽, 코너 안내
import {build} from 'esbuild';await build({stdin:{contents:"export * from './src/track.js';export * from './src/sim.js';export * from './src/circuits.js';export * from './src/coach.js';export * from './src/simbase.js'",resolveDir:'.'},bundle:true,format:'esm',outfile:'/tmp/simtt.mjs',loader:{'.json':'json'},logLevel:'error'});
const m=await import('/tmp/simtt.mjs');const ids=process.argv[2]?process.argv[2].split(','):Object.keys(m.CIRCUITS);const laps=+(process.argv[3]||3),mode=process.argv[4]||'race',wet=process.argv[5]==='wet';
for(const id of ids){m.setCircuit(id);m.setDRS(m.CIRCUIT.drs);m.setCorners(m.CIRCUIT.corners);const T=m.buildTrack();T.prof=m.speedProfile(T,1.85);
 let seed=7;Math.random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const S=m.makeSim(T,{mode,laps,wet,comp:wet?'I':'M',driver:'LEC',grid:11,diff:'normal',assist:'normal',grip:1,wear:'scaled',track:id});S.auto=S.driver(+(process.env.SK||.9));const inp={thr:0,brk:0,steer:0};if(mode==='race')S.startLights();
 const P=S.player;let off=0,maxv=0,pitted=0,stopT=null;const ev={},offAt={},lapT=[];
 for(let i=0;i<laps*160*120+9000;i++){S.step(1/120,inp);if(P.surf>1&&!P.pit){off++;const k=Math.round(P.s/200)*200;offAt[k]=(offAt[k]||0)+1}maxv=Math.max(maxv,P.vx);
  if(P.lap===1&&!pitted&&mode==='race'&&!P.pit){P.pitReq=true;P.nextComp='H';pitted=1}
  for(const e of S.events){ev[e.t]=(ev[e.t]||0)+1;if(e.t==='lap'&&e.last)lapT.push(+e.last.toFixed(1));if(e.t==='stop'&&e.c.player)stopT=e.v}S.events.length=0;if(S.state==='done')break}
 const out=S.cars.filter(c=>c.out).length,done=S.cars.filter(c=>c.fin).length,minLap=Math.min(...S.cars.map(c=>c.lap));
 console.log(id,'L',T.L|0,'state',S.state,'P.lap',P.lap,'laps',lapT.join('/'),'top',(maxv*3.6)|0,'off_s',(off/120).toFixed(1),'stop',stopT&&stopT.toFixed(1),'cars',S.cars.length,'out',out,'fin',done,'minLap',minLap,'crash',ev.crash||0,'drs',ev.drs||0,'pos',P.pos);
 console.log('  off at',Object.entries(offAt).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([s,n])=>s+':'+(n/120).toFixed(1)).join(' '),'outAt',S.cars.filter(c=>c.out).map(c=>c.s|0).join(','));
 // 피트 경로와 방호벽(dr/dl 한계) 및 다른 구간
 let bad=[];for(let q=m.PIT.in;q<m.PIT.out;q+=4){const s=(q+T.L)%T.L,o=T.pos(s,T.pitLat(s),{});for(let k=0;k<T.N;k+=2){const d=Math.abs(((k*T.ds-s+T.L*1.5)%T.L)-T.L/2);if(d>80&&Math.hypot(o.x-T.x[k],o.z-T.z[k])<10){bad.push(q|0);break}}}
 console.log('  pit-overlap',bad.slice(0,8).join(',')||'none');
}
