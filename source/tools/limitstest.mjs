// 트랙 이탈 심판 점검: 내 차를 직접 흰 선 밖에 놓고 경고, 페널티, 예외를 확인
import {build} from 'esbuild';await build({stdin:{contents:"export * from './src/track.js';export * from './src/sim.js';export * from './src/limits.js'",resolveDir:'.'},bundle:true,format:'esm',outfile:'/tmp/lim.mjs',loader:{'.json':'json'},logLevel:'error'});
const m=await import('/tmp/lim.mjs');const T=m.buildTrack();let bad=0;const ok=(n,v)=>{console.log(v?'통과':'실패',n);if(!v)bad=1};
const wrap=d=>((d+T.L/2)%T.L+T.L)%T.L-T.L/2;
const mk=(race=true)=>{const S={t:100,t0:0,events:[],cars:[],prof:m.speedProfile(T,1.85)};const c={s:300,dist:300,lat:0,vx:60,vy:0,yo:0};const o={s:310,dist:310,lat:0,vx:50,code:'VER'};S.cars=[c,o];const f=m.makeLimits(S,T,wrap,race);
 const run=(lat,sec,vx=60)=>{c.lat=lat;c.vx=vx;for(let i=0;i<sec*120;i++){S.t+=1/120;f(c,1/120,S.events.length)}};return{S,c,o,run}};
const edge=T.at(T.wr,300);const out=edge+2,inn=0;
{const{S,c,o,run}=mk();o.dist=900;for(let i=0;i<5;i++){run(out,.5);run(inn,.5)}const t=S.events.map(e=>e.t);ok('경고 2번, 흑백기 1번',t.filter(x=>x==='strike').length===3);ok('4, 5번째는 5초씩',c.tpen===10);ok('랩 무효',c.inv===true)}
{const{S,c,o,run}=mk();o.dist=900;run(edge+.6,1);run(inn,.5);ok('바퀴가 선에 걸쳐 있으면 이탈 아님',!S.events.length)}
{const{S,c,o,run}=mk();o.dist=900;run(out,.5,20);run(inn,.5,20);ok('정상 속도의 느린 이탈은 셈',S.strikes===1);run(out,.2,60);run(out,.5,10);run(inn,.5,10);ok('크게 느려진 이탈은 세지 않음',S.strikes===1)}
{const{S,c,o,run}=mk();run(out,.5);c.dist=320;run(inn,.5);ok('밖에서 추월하면 돌려주라고 안내',S.events.some(e=>e.t==='giveback'));run(inn,9);ok('돌려주지 않으면 10초',c.tpen===10)}
{const{S,c,o,run}=mk();run(out,.5);c.dist=320;run(inn,.5);c.dist=305;run(inn,9);ok('돌려주면 페널티 없음',!c.tpen&&S.events.some(e=>e.t==='gaveback'))}
{const{S,c,o,run}=mk();run(out,.5,80);c.dist=320;run(out,.3,30);run(inn,.5,40);ok('크게 감속했어도 밖에서 추월했으면 돌려줘야 함',S.events.some(e=>e.t==='giveback')&&S.give?.code===o.code)}
{const{S,c,o,run}=mk(false);o.dist=900;for(let i=0;i<5;i++){run(out,.5);run(inn,.5)}ok('자유 주행은 페널티 없음',!c.tpen&&c.inv)}
process.exit(bad);
