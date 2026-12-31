"""Animated fireworks loop (40 s, 1280x720, 24 fps) for the New Year countdown. Needs numpy, scipy, opencv, ffmpeg.
Run in parts, then join with ffmpeg concat (crf 25): python3 fireworks.py FIRST_FRAME LAST_FRAME out.mp4, 0 to 960. The loop is seamless."""
import numpy as np,subprocess,sys
try: import cv2
except Exception: cv2=None
from scipy.ndimage import gaussian_filter
W,H,FPS,L=1280,720,24,40.0
rng=np.random.default_rng(2027)
C=np.array([[255,196,70],[255,90,110],[90,150,255],[255,255,245],[90,230,170],[225,110,255],[255,140,50],[70,220,255]],float)/255
S=[];t=0.
while t<L:
    n=2 if rng.random()<.3 else 1
    for _ in range(n):
        big=rng.random()<.45
        S.append(dict(t=t+rng.random()*.25,x=rng.uniform(.04,.96)*W,y=rng.uniform(.10,.52)*H,v=rng.uniform(360,540) if big else rng.uniform(190,290),n=int(rng.uniform(200,320)) if big else 110,c=C[rng.integers(8)],c2=C[rng.integers(8)],k=rng.choice(['ball','ball','ring','willow','two']),life=rng.uniform(2.3,3.2),s=int(rng.integers(1e9))))
    t+=rng.uniform(.2,.46)
S=[s for s in S if s['t']<L]
for s in S:
    r=np.random.default_rng(s['s']);n=s['n'];a=r.uniform(0,2*np.pi,n);z=r.uniform(-1,1,n);q=np.sqrt(1-z*z)
    sp=np.ones(n) if s['k']!='two' else np.where(np.arange(n)%2,1,.5)
    if s['k']=='ring': vx,vy=np.cos(a),np.sin(a)*.45+np.cos(a)*.25
    else: vx,vy=q*np.cos(a),q*np.sin(a)
    j=r.uniform(.92,1.05,n)*sp*s['v'];s['vx']=vx*j;s['vy']=vy*j;s['tw']=r.uniform(0,6.28,n)
    s['col']=np.where((np.arange(n)%2==1)[:,None],s['c2'],s['c']) if s['k']=='two' else np.repeat(s['c'][None],n,0)
    if s['k']=='willow': s['col'][:]=C[0];s['life']=3.4
yy=np.linspace(0,1,H)[:,None,None];SKY=(np.array([6,8,30])*(1-yy)+np.array([44,18,66])*yy)/255*np.ones((H,W,1))
def splat(b,x,y,c):
    xi=np.floor(x).astype(int);yi=np.floor(y).astype(int);fx=x-xi;fy=y-yi
    for dx in(0,1):
        for dy in(0,1):
            X=xi+dx;Y=yi+dy;w=(fx if dx else 1-fx)*(fy if dy else 1-fy);m=(X>=0)&(X<W)&(Y>=0)&(Y<H);np.add.at(b,(Y[m],X[m]),c[m]*w[m,None])
def run(f0,f1,out):
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-threads','1','-preset','medium','-crf','17','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE)
    b=np.zeros((H,W,3));sub=4
    for f in range(f0-int(3.8*FPS),f1):
        b*=.80
        for u in range(sub):
            T=(f+u/sub)/FPS
            for s in S:
                a=(T-s['t'])%L;
                up=(T-s['t']+.9)%L
                if up<.9:
                    e=up/.9;ry=H+(s['y']-H)*(1-(1-e)**2);splat(b,np.array([s['x']+np.sin(e*20)*1.5]),np.array([ry]),np.array([[1.6,1.2,.6]]))
                if a<s['life']:
                    k=2.1 if s['k']!='willow' else 1.5;d=(1-np.exp(-k*a))/k;g=26*a*a
                    fa=(1-a/s['life'])**1.3;tw=1 if a<s['life']*.55 else .5+.5*np.sin(a*38+s['tw'])
                    hot=max(0,1-a*3.2);c=(s['col']*(1-hot)+hot)*(fa*np.ones(len(s['vx']))*tw)[:,None]*1.0
                    splat(b,s['x']+s['vx']*d,s['y']+s['vy']*d+g,c)
        if f<f0: continue
        fl=np.zeros(3)
        for s in S:
            a=(f/FPS-s['t'])%L
            if a<.5: fl+=s['c']*(1-a/.5)*.05
        sm=b[::4,::4] if 0 else b.reshape(H//4,4,W//4,4,3).mean((1,3))
        gl=gaussian_filter(sm,(2.2,2.2,0))*3.2+gaussian_filter(sm,(9,9,0))*5
        gl=gl.repeat(4,0).repeat(4,1) if cv2 is None else cv2.resize(gl,(W,H),interpolation=cv2.INTER_LINEAR)
        im=SKY+fl*(1-yy*.6)+gaussian_filter(b,(.7,.7,0))*3.4+gl
        im=1-np.exp(-im*1.7)
        p.stdin.write((np.clip(im,0,1)*255).astype(np.uint8).tobytes())
    p.stdin.close();p.wait()
run(int(sys.argv[1]),int(sys.argv[2]),sys.argv[3])
