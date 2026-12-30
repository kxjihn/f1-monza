import json,numpy as np,urllib.request,math,struct,zlib,subprocess,io
T=np.loadtxt('data/tum_tracks_Monza.csv',delimiter=',',comments='#')
R=np.loadtxt('data/tum_racelines_Monza.csv',delimiter=',',comments='#')
g=np.array(json.load(open('data/it-1922.geojson'))['features'][0]['geometry']['coordinates'])
lat0,lon0=45.6216,9.2888
k=111320.0
G=np.c_[(g[:,0]-lon0)*k*math.cos(math.radians(lat0)),(g[:,1]-lat0)*110574+0]
def rs(P,n):
    P=np.vstack([P,P[:1]]);d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))];u=np.linspace(0,d[-1],n,endpoint=False)
    return np.c_[np.interp(u,d,P[:,0]),np.interp(u,d,P[:,1])],d[-1]
C,L=rs(T[:,:2],1500);G2,LG=rs(G,3000);print('len',L,LG)
# ICP rigid+scale
A=C.copy();off=G2.mean(0)-C.mean(0);M=np.eye(2);t=off
for i in range(60):
    P=C@M.T+t;D=((P[:,None]-G2[None])**2).sum(-1);j=D.argmin(1);Q=G2[j]
    cp,cq=C.mean(0),Q.mean(0);H=(C-cp).T@(Q-cq);U,S,V=np.linalg.svd(H);Rm=(V.T@U.T);s=1.0
    M=s*Rm;t=cq-M@cp
print('rms',math.sqrt(D.min(1).mean()),'rot',math.degrees(math.atan2(M[1,0],M[0,0])),t)
np.savez('data/geo.npz',M=M,t=t)
# dem
import os
z=14;n=2**z
def tx(lon,lat): return (lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
tiles={}
def tile(x,y):
    if (x,y) not in tiles:
        f=f'data/dem_{x}_{y}.png'
        if not os.path.exists(f): subprocess.check_call(['curl','-sSf','-o',f,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'])
        raw=subprocess.check_output(['ffmpeg','-v','error','-i',f,'-f','rawvideo','-pix_fmt','rgb24','-'])
        a=np.frombuffer(raw,np.uint8).reshape(256,256,3).astype(float);tiles[(x,y)]=a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768
    return tiles[(x,y)]
def el(p):
    lon=lon0+p[0]/(k*math.cos(math.radians(lat0)));lat=lat0+p[1]/110574
    x,y=tx(lon,lat);return tile(int(x),int(y))[int((y%1)*256),int((x%1)*256)]
step=20;P=C@M.T+t;mn=C.min(0)-400;mx=C.max(0)+400
nx=int((mx[0]-mn[0])/step)+1;ny=int((mx[1]-mn[1])/step)+1
E=np.array([[el(M@np.array([mn[0]+i*step,mn[1]+j*step])+t) for i in range(nx)] for j in range(ny)])
def sm(E,s):
    r=int(3*s);w=np.exp(-np.arange(-r,r+1)**2/2/s/s);w/=w.sum()
    f=lambda v:np.convolve(np.pad(v,r,mode='edge'),w,'valid')
    return np.apply_along_axis(f,0,np.apply_along_axis(f,1,E))
E=sm(E,3.5);
el2=[E[int((c[1]-mn[1])/step),int((c[0]-mn[0])/step)] for c in C[::100]]
print(np.round(el2,1),E.min(),E.max(),nx,ny)
base=E.min()
r=lambda a,d:[round(float(x),d) for x in np.ravel(a)]
json.dump(dict(center=r(T[:,:2],2),wr=r(T[:,2],2),wl=r(T[:,3],2),race=r(R,2),dem=dict(x0=float(mn[0]),y0=float(mn[1]),step=step,nx=nx,ny=ny,h=r(E-base,2))),open('src/monza.json','w'),separators=(',',':'))
# corners
CC,_=rs(T[:,:2],int(L/5));d=np.roll(CC,-1,0)-np.roll(CC,1,0);h=np.unwrap(np.arctan2(d[:,1],d[:,0]));kap=np.gradient(h)/5
kap=np.convolve(np.r_[kap,kap[:4]],np.ones(5)/5,'valid')
on=False
for i,v in enumerate(kap):
    if abs(v)>.004 and not on: on=True;s0=i;mxk=0
    if on:
        mxk=v if abs(v)>abs(mxk) else mxk
        if abs(v)<.004 or v*mxk<0: on=False;print('corner',s0*5,i*5,'R',round(1/mxk),CC[i].round())
print('widths',T[:,2].min(),T[:,2].max(),T[:,3].min(),T[:,3].max())
