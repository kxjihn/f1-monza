# Spa, Silverstone, Suzuka, Monaco 데이터를 src/tracks/*.json으로 만듦 (Monza는 track.py).
# data/ 에 필요한 것: TUMFTM racetrack-database의 tracks/·racelines/ CSV(<name>.csv, <name>_race.csv),
# bacinger/f1-circuits의 circuits/*.geojson. 고도 타일(AWS terrarium)은 자동으로 받음.
import json,math,os,subprocess,numpy as np
def rs(P,step=None,n=None):
    Q=np.vstack([P,P[:1]]);d=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))];n=n or int(round(d[-1]/step));u=np.linspace(0,d[-1],n,endpoint=False)
    return np.c_[[np.interp(u,d,Q[:,i]) for i in range(Q.shape[1])]].T if False else np.c_[np.interp(u,d,Q[:,0]),np.interp(u,d,Q[:,1])],d[-1]
def circ(v,sig):
    r=int(3*sig);w=np.exp(-np.arange(-r,r+1)**2/2/sig/sig);w/=w.sum();return np.convolve(np.r_[v[-r:],v,v[:r]],w,'valid')
def geo(g):
    c=np.array(json.load(open(f'data/{g}.geojson'))['features'][0]['geometry']['coordinates'])
    if np.allclose(c[0],c[-1]): c=c[:-1]
    lat0,lon0=c[:,1].mean(),c[:,0].mean();k=111320*math.cos(math.radians(lat0))
    return np.c_[(c[:,0]-lon0)*k,(c[:,1]-lat0)*110574],(lat0,lon0,k)
def reg(C,G):
    G2,_=rs(G,4);S=C[::4];best=None
    for a0 in range(0,360,30):
        a=math.radians(a0);M=np.array([[math.cos(a),-math.sin(a)],[math.sin(a),math.cos(a)]]);t=G2.mean(0)-M@S.mean(0)
        for i in range(50):
            P=S@M.T+t;D=((P[:,None]-G2[None])**2).sum(-1);Q=G2[D.argmin(1)]
            cp,cq=S.mean(0),Q.mean(0);U,_,V=np.linalg.svd((S-cp).T@(Q-cq));M=V.T@U.T
            if np.linalg.det(M)<0: V[1]*=-1;M=V.T@U.T
            t=cq-M@cp
        r=D.min(1).mean()
        if best is None or r<best[0]: best=(r,M,t)
    return best[1],best[2]
tiles={}
def elev(lon,lat,z=14):
    n=2**z;x=(lon+180)/360*n;y=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n;k=(int(x),int(y))
    if k not in tiles:
        f=f'data/dem_{k[0]}_{k[1]}.png'
        if not os.path.exists(f): subprocess.check_call(['curl','-sSf','-o',f,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{k[0]}/{k[1]}.png'])
        a=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',f,'-f','rawvideo','-pix_fmt','rgb24','-']),np.uint8).reshape(256,256,3).astype(float)
        tiles[k]=a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768
    return tiles[k][int((y%1)*256),int((x%1)*256)]
def raceline(C,w,margin=1.1,it=4000):
    # 폭 안에서 곡률(2차 차분)을 줄이는 반복 계산
    d=np.roll(C,-1,0)-np.roll(C,1,0);d/=np.linalg.norm(d,axis=1)[:,None];N=np.c_[d[:,1],-d[:,0]];a=np.zeros(len(C));lim=w-margin
    for k in range(it):
        P=C+N*a[:,None];D=np.roll(P,-2,0)-4*np.roll(P,-1,0)+6*P-4*np.roll(P,1,0)+np.roll(P,2,0)
        a=np.clip(a-.05*(D*N).sum(1),-lim,lim)
    return C+N*a[:,None]
# line: 원본 좌표(geojson 첫 점 기준)에서 지금 쓰는 출발선 위치(m), startS: 게임 좌표에서 출발선 위치
CFG=dict(
    spa=dict(tum='Spa',g='be-1925',line=0,startS=200,sm=35),
    silverstone=dict(tum='Silverstone',g='gb-1948',line=3120,startS=240,sm=30),
    suzuka=dict(tum='Suzuka',g='jp-1962',line=0,startS=260,sm=55),
    monaco=dict(tum=None,g='mc-1929',line=2320,startS=190,half=5.6,sm=70,tunnel=(1700,2050)))
os.makedirs('src/tracks',exist_ok=True)
for key,c in CFG.items():
    G,(lat0,lon0,k)=geo(c['g'])
    if c['tum']:
        T=np.loadtxt(f"data/{c['tum']}.csv",delimiter=',',comments='#');R=np.loadtxt(f"data/{c['tum']}_race.csv",delimiter=',',comments='#')
        C,L=rs(T[:,:2],5);n=len(C);M,t=reg(C,G)
        s_geo=(((C@M.T+t-G[0])**2).sum(1).argmin())*L/n
        wr=np.interp(np.arange(n)/n,np.arange(len(T))/len(T),T[:,2]);wl=np.interp(np.arange(n)/n,np.arange(len(T))/len(T),T[:,3])
        race=R[:,:2]
    else:
        # 폭·레이싱 라인 데이터가 없는 곳: 폭은 일정하게, 라인은 계산
        P,L=rs(G,2);x=circ(P[:,0],3);y=circ(P[:,1],3);C,L=rs(np.c_[x,y],5);n=len(C);M,t=np.eye(2),np.zeros(2);s_geo=0
        wr=np.full(n,c['half']);wl=wr.copy();race=raceline(C,wr)
    s0=(s_geo+c['line']-c['startS'])%L;k0=int(round(s0/(L/n)))%n
    C=np.roll(C,-k0,0);wr=np.roll(wr,-k0);wl=np.roll(wl,-k0)
    race=np.roll(race,-((race-C[0])**2).sum(1).argmin(),0)
    W=C@M.T+t  # 지리 좌표(동·북, m)
    ll=lambda p:(lon0+p[0]/k,lat0+p[1]/110574)
    prof=np.array([elev(*ll(p)) for p in W]);ds=L/n
    if 'tunnel' in c:
        a,b=[int((v+c['startS'])/ds)%n for v in c['tunnel']];idx=np.arange(a,b);prof[idx]=np.linspace(prof[a],prof[b],len(idx))
    prof=circ(prof,c['sm']/ds)
    step=14;mn=C.min(0)-400;mx=C.max(0)+400;nx=int((mx[0]-mn[0])/step)+1;ny=int((mx[1]-mn[1])/step)+1
    gx=mn[0]+np.arange(nx)*step;gy=mn[1]+np.arange(ny)*step
    E=np.array([[elev(*ll(M@np.array([X,Y])+t)) for X in gx] for Y in gy])
    f=lambda v,s=2.5:np.convolve(np.pad(v,int(3*s),mode='edge'),(lambda w:w/w.sum())(np.exp(-np.arange(-int(3*s),int(3*s)+1)**2/2/s/s)),'valid')
    E=np.apply_along_axis(f,0,np.apply_along_axis(f,1,E))
    # 도로 근처는 주행 방향으로 매끈하게 만든 고도를 씀 (좌우로 기울거나 울퉁불퉁하지 않게)
    X,Y=np.meshgrid(gx,gy);Q=np.c_[X.ravel(),Y.ravel()];H=E.ravel().copy()
    for i in range(0,len(Q),4000):
        D=np.sqrt(((Q[i:i+4000,None]-C[None])**2).sum(-1));m=D.min(1)
        w=np.exp(-((D-m[:,None])/12)**2);road=(w*prof).sum(1)/w.sum(1)
        b=np.clip((m-28)/60,0,1);b=b*b*(3-2*b);H[i:i+4000]=road*(1-b)+H[i:i+4000]*b
    base=H.min();r=lambda a,d:[round(float(v),d) for v in np.ravel(a)]
    json.dump(dict(center=r(C,2),wr=r(wr,2),wl=r(wl,2),race=r(race,2),dem=dict(x0=float(round(mn[0],2)),y0=float(round(mn[1],2)),step=step,nx=nx,ny=ny,h=r(H-base,1))),open(f'src/tracks/{key}.json','w'),separators=(',',':'))
    q=prof-base;g=np.diff(np.r_[q,q[0]])/ds
    print(key,'len',round(L),'elev',round(q.min()),round(q.max()),'maxgrade',round(float(np.abs(g).max()),3),'kB',os.path.getsize(f'src/tracks/{key}.json')//1000)
