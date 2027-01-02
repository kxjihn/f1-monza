// 도로 위(높이 0.35~3.8m)에 놓인 물체가 없는지 서킷별로 확인. 결과가 {}면 통과 (모나코 헤어핀의 0번 메시는 도로 자체라 정상)
import {chromium} from 'playwright-core';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--allow-file-access-from-files']});
const p=await b.newPage({viewport:{width:320,height:200}});p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,500)));p.setDefaultTimeout(900000);
await p.addInitScript(()=>window.__test=1);await p.goto('file://'+(process.argv[2]||new URL('../dist/index.html',import.meta.url).pathname));await p.waitForFunction(()=>window.ready);
for(const id of (process.argv[3]||'monza,spa,silverstone,suzuka,monaco').split(',')){
 console.log(await p.evaluate(async id=>{const G=window.G;G.O.track=id;G.setup();await new Promise(r=>setTimeout(r,200));const T=G.T,W=G.cam.parent||G.scene,THREE=G.THREE;G.scene.updateMatrixWorld(true);
  const cell=new Map(),key=(x,z)=>Math.floor(x/24)*4096+Math.floor(z/24);for(let k=0;k<T.N;k++){const q=key(T.x[k],T.z[k]);(cell.get(q)||cell.set(q,[]).get(q)).push(k)}
  const on=(x,y,z)=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const k of cell.get(key(x+a*24,z+b*24))||[]){const dx=x-T.x[k],dz=z-T.z[k];if(Math.abs(dx*T.tx[k]+dz*T.tz[k])>1.2)continue;const lat=dx*T.rx[k]+dz*T.rz[k];if(lat<T.wr[k]-.3&&lat>-T.wl[k]+.3){const h=y-G.T.pos(k*T.ds,lat,{}).y;if(h>.35&&h<3.8)return k}}return -1};
  const res={};const v=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],m=new THREE.Matrix4(),im=new THREE.Matrix4();
  const world=G.scene.children.find(o=>o.isGroup&&o.children.length>20);let mi=0;
  world.traverse(o=>{if(!o.isMesh)return;const idx=mi++,g=o.geometry,pos=g.attributes.position;if(!pos)return;g.computeBoundingSphere();if(g.boundingSphere.radius>3000)return;const n=g.index?g.index.count:pos.count,cnt=o.isInstancedMesh?o.count:1;
   for(let inst=0;inst<cnt;inst++){m.copy(o.matrixWorld);if(o.isInstancedMesh){o.getMatrixAt(inst,im);m.multiply(im)}
    for(let t=0;t<n;t+=3){for(let q=0;q<3;q++)v[q].fromBufferAttribute(pos,g.index?g.index.getX(t+q):t+q).applyMatrix4(m);
     const S=Math.min(60,Math.ceil(Math.max(v[0].distanceTo(v[1]),v[1].distanceTo(v[2]),v[0].distanceTo(v[2]))/1.5));if(S<1)continue;let hit=-1;
     for(let i=0;i<=S&&hit<0;i++)for(let j=0;j<=S-i;j++){const a=i/S,b=j/S,c=1-a-b;hit=on(v[0].x*a+v[1].x*b+v[2].x*c,v[0].y*a+v[1].y*b+v[2].y*c,v[0].z*a+v[1].z*b+v[2].z*c);if(hit>=0)break}
     if(hit>=0){const k=idx+":"+g.type+JSON.stringify(g.parameters||0)+(o.material.color?.getHexString?.())+(o.isInstancedMesh?" inst"+inst+" pos"+[m.elements[12],m.elements[13],m.elements[14]].map(Math.round)+" scale"+[m.elements[0],m.elements[5],m.elements[10]].map(a=>a.toFixed(1))+" n"+o.count:"");const r=res[k]||=new Set();{const p=v[0],dx=p.x-T.x[hit],dz=p.z-T.z[hit];r.add(Math.round(hit*T.ds)+"(lat"+(dx*T.rx[hit]+dz*T.rz[hit]).toFixed(1)+"/w"+T.wr[hit].toFixed(1)+" h"+(p.y-G.T.pos(hit*T.ds,0,{}).y).toFixed(1)+")")}}}}});
  return id+' '+JSON.stringify(Object.fromEntries(Object.entries(res).map(([k,v])=>[k,[...v].slice(0,4).join(',')+(v.size>14?'…'+v.size:'')])))},id));}
await b.close();
