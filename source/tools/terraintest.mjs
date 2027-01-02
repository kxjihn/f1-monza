// 지면 점검: 화면에 그리는 지면 삼각형이 도로나 런오프 위로 솟는지 서킷별로 확인
import {build} from 'esbuild';await build({stdin:{contents:"export * from './src/track.js';export * from './src/circuits.js';export * from './src/terrain.js'",resolveDir:'.'},bundle:true,format:'esm',outfile:'/tmp/terr.mjs',loader:{'.json':'json'},logLevel:'error'});
const m=await import('/tmp/terr.mjs');let fail=0;
for(const id of Object.keys(m.CIRCUITS)){m.setCircuit(id);const T=m.buildTrack(),near=m.nearTerrain(T),far=m.farTerrain(T,near),H=m.height;
 const C=5,cells=new Map();
 for(const d of [near,far])for(let t=0;t<d.id.length;t+=3){const v=[0,1,2].map(k=>d.pos.slice(d.id[t+k]*3,d.id[t+k]*3+3));const xs=v.map(p=>p[0]),zs=v.map(p=>p[2]);for(let i=Math.floor(Math.min(...xs)/C);i<=Math.floor(Math.max(...xs)/C);i++)for(let j=Math.floor(Math.min(...zs)/C);j<=Math.floor(Math.max(...zs)/C);j++){const k=i+','+j;(cells.get(k)||cells.set(k,[]).get(k)).push(v)}}
 let worst=0,at=0,n=0,hole=0;
 for(let i=0;i<T.N;i++)for(let lat=-T.dl[i];lat<=T.dr[i];lat+=.75){const x=T.x[i]+T.rx[i]*lat,z=T.z[i]+T.rz[i]*lat,road=H(x,z)+T.lift[i];let top=-1e9;
  for(const [a,b,c] of cells.get(Math.floor(x/C)+','+Math.floor(z/C))||[]){const det=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(!det)continue;const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/det,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/det,w=1-u-v;if(u>=-1e-6&&v>=-1e-6&&w>=-1e-6)top=Math.max(top,u*a[1]+v*b[1]+w*c[1])}
  if(top<-1e8)hole++;const e=top-road;if(e>0){n++;if(e>worst){worst=e;at=Math.round(i*T.ds)}}}
 console.log(id,'솟은 곳',n,'최대',worst.toFixed(3),'m @',at,'| 구멍',hole,'| 삼각형',(near.id.length+far.id.length)/3|0);if(worst>.005||hole)fail=1}
process.exit(fail);
