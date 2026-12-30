import * as THREE from 'three';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, un) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + fs, uniforms: un, depthTest: false, depthWrite: false });
export function makePost(renderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q);
  const run = (m, t) => { q.material = m; renderer.setRenderTarget(t); renderer.render(sc, cam); }, HF = { type: THREE.HalfFloatType, depthBuffer: false };
  const v = x => ({ value: x });
  const mb = pass(`uniform sampler2D t,d,s0;uniform float so;uniform mat4 iVP,pVP,box[4];uniform float k;uniform int nb;uniform vec3 cp;
vec3 ok(vec3 c){return (c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<1e5&&c.g<1e5&&c.b<1e5)?min(c,vec3(60.)):vec3(0.);}
vec4 mixS(vec3 c){if(so<.5)return vec4(c,1.);vec4 k=textureLod(s0,u,0.);return vec4(c*(1.-clamp(k.a,0.,1.))+ok(k.rgb),1.);}
void main(){float z=textureLod(d,u,0.).x;vec4 w=iVP*vec4(vec3(u,z)*2.-1.,1.);w/=w.w;bool c=false;for(int i=0;i<4;i++){if(i>=nb)break;vec3 l=(box[i]*vec4(w.xyz,1.)).xyz;if(abs(l.x)<1.02&&l.y>.03&&l.y<1.15&&abs(l.z)<2.85){c=true;break;}}
vec3 col=ok(textureLod(t,u,0.).rgb);if(c||k<=0.){gl_FragColor=mixS(min(col,vec3(60.)));return;}vec4 p=pVP*vec4(w.xyz,1.);vec2 vl=(u-(p.xy/p.w*.5+.5))*k;float l=length(vl);if(l>.05)vl*=.05/l;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 s=vec3(0.);for(int i=0;i<9;i++)s+=ok(textureLod(t,clamp(u+vl*((float(i)+j)/9.-.5),0.,1.),0.).rgb);gl_FragColor=mixS(s/9.);}`, { t: v(null), d: v(null), s0: v(null), so: v(0), iVP: v(new THREE.Matrix4()), pVP: v(new THREE.Matrix4()), box: v([0, 1, 2, 3].map(() => new THREE.Matrix4())), nb: v(0), k: v(1), cp: v(new THREE.Vector3()) });
  const dn = pass(`uniform sampler2D t;uniform vec2 p;uniform float f;vec3 g(vec2 o){vec3 c=texture2D(t,u+o*p).rgb;if(f>.5){float l=max(c.r,max(c.g,c.b));c*=max(0.,l-1.)/max(l,.001);c/=1.+l*.02;}return c;}void main(){vec3 s=g(vec2(0.))*.125+(g(vec2(-2.,-2.))+g(vec2(2.,-2.))+g(vec2(-2.,2.))+g(vec2(2.,2.)))*.03125+(g(vec2(0.,-2.))+g(vec2(0.,2.))+g(vec2(-2.,0.))+g(vec2(2.,0.)))*.0625+(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.125;gl_FragColor=vec4(s,1.);}`, { t: v(null), p: v(new THREE.Vector2()), f: v(0) });
  const up = pass(`uniform sampler2D t,b;uniform vec2 p;uniform float r;void main(){vec3 s=vec3(0.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture2D(t,u+vec2(i,j)*p).rgb*float((2-abs(i))*(2-abs(j)));gl_FragColor=vec4(texture2D(b,u).rgb+s/16.*r,1.);}`, { t: v(null), b: v(null), p: v(new THREE.Vector2()), r: v(.85) });
  const fin = pass(`uniform sampler2D t,b;uniform float ex,bl,tm,rain,asp,fade,sp;uniform vec2 px;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 aces(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
vec2 drops(vec2 v){vec2 o=vec2(0.);for(int k=0;k<2;k++){float s=9.+float(k)*8.;vec2 q=v*vec2(asp,1.)*s;q.y+=tm*(.15+.2*float(k));vec2 c=floor(q),f=fract(q)-.5;float r=h(c+float(k)*9.);float t=fract(tm*.22+r*7.);if(r>.86){vec2 d=f-(vec2(h(c+3.),h(c+5.))-.5)*.5;float l=length(d);float R=.17*(1.-t);o+=d*smoothstep(R,R*.35,l)*-1.1;}}return o;}
void main(){vec2 v=u;if(rain>0.)v+=drops(u)*rain*.11;vec2 c=v-.5;float r2=dot(c,c);vec2 ca=c*r2*.006;vec3 s=vec3(texture2D(t,v+ca).r,texture2D(t,v).g,texture2D(t,v-ca).b);
vec3 nb=(texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb)*.25;s=max(s+clamp(s-nb,-.08,.08)*.35,0.);
s=s+texture2D(b,v).rgb*bl;s*=ex*1.5*(1.-r2*.62);s=aces(s);s=pow(s,vec3(1./2.2));float l=dot(s,vec3(.3,.6,.1));s=mix(vec3(l),s,1.08);s+=(h(u*917.+fract(tm)*7.)-.5)*.022;gl_FragColor=vec4(s*fade,1.);}`, { t: v(null), b: v(null), ex: v(1), bl: v(.1), tm: v(0), rain: v(0), asp: v(1), fade: v(1), sp: v(0), px: v(new THREE.Vector2()) });
  const P = { rt: null, refl: null, prev: new THREE.Matrix4(), first: true, mbOn: 1 }; let SP, A, D = [], Up = [];
  P.resize = (w, h, o) => {
    SP?.dispose(); P.rt?.dispose(); P.rt?.depthTexture?.dispose(); A?.dispose();[...D, ...Up].forEach(r => r.dispose()); P.refl?.dispose(); D = []; Up = [];
    P.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: o.msaa }); P.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); A = new THREE.WebGLRenderTarget(w, h, HF); SP = new THREE.WebGLRenderTarget(Math.ceil(w * (o.spray ?? .5)), Math.ceil(h * (o.spray ?? .5)), HF); P.mbOn = o.mb ?? 1;
    let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); D.push(new THREE.WebGLRenderTarget(a, b, HF)); Up.push(new THREE.WebGLRenderTarget(a, b, HF)); }
    P.refl = new THREE.WebGLRenderTarget(Math.max(64, w * o.refl | 0), Math.max(64, h * o.refl | 0), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); fin.uniforms.asp.value = w / h; fin.uniforms.px.value.set(1 / w, 1 / h); P.w = w; P.h = h;
  };
  const cc = new THREE.Color(), vp = new THREE.Matrix4(), M = mb.uniforms;
  P.render = (scene, c, o) => {
    renderer.setRenderTarget(P.rt); renderer.render(scene, c); P.calls = renderer.info.render.calls; P.tris = renderer.info.render.triangles;
    const sp = scene.userData.spray, on = sp && sp.userData.n > 0; M.so.value = on ? 1 : 0; if (on) { // 연기·물보라: 절반 해상도
      const y = sp.userData.m.uniforms, h0 = y.h.value, e = c.projectionMatrix.elements, ca = renderer.getClearAlpha(); renderer.getClearColor(cc); y.d.value = P.rt.depthTexture; y.px.value.set(1 / SP.width, 1 / SP.height); y.ab.value.set(e[10], e[14]); y.h.value = h0 * SP.height / P.h; renderer.setClearColor(0, 0); renderer.setRenderTarget(SP); renderer.render(sp, c); renderer.setClearColor(cc, ca); y.h.value = h0; M.s0.value = SP.texture;
    }
    vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (P.first) { P.prev.copy(vp); P.first = false; }
    M.t.value = P.rt.texture; M.d.value = P.rt.depthTexture; M.iVP.value.copy(vp).invert(); M.pVP.value.copy(P.prev); M.k.value = P.mbOn * o.blur; M.nb.value = o.boxes.length; o.boxes.forEach((b, i) => M.box.value[i].copy(b)); run(mb, A); P.prev.copy(vp);
    let s = A; D.forEach((d, i) => { dn.uniforms.t.value = s.texture; dn.uniforms.p.value.set(1 / s.width, 1 / s.height); dn.uniforms.f.value = i ? 0 : 1; run(dn, d); s = d; });
    let t = D[5]; for (let i = 4; i >= 0; i--) { up.uniforms.t.value = t.texture; up.uniforms.b.value = D[i].texture; up.uniforms.p.value.set(1 / t.width, 1 / t.height); run(up, Up[i]); t = Up[i]; }
    const F = fin.uniforms; F.t.value = A.texture; F.b.value = t.texture; F.ex.value = o.exposure; F.bl.value = o.bloom; F.tm.value = o.time % 100; F.rain.value = o.rain; F.fade.value = o.fade; run(fin, null);
  };
  return P;
}
