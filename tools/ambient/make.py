# Original ambient music for Earthlight Radio: slow chords, long fades, no drums, no beat, no samples. Rendered with numpy only.
import numpy as np, sys, subprocess
from scipy.signal import fftconvolve, butter, sosfilt
SR=44100; LEN=420
MODES={"ionian":[0,2,4,5,7,9,11],"lydian":[0,2,4,6,7,9,11],"dorian":[0,2,3,5,7,9,10],"aeolian":[0,2,3,5,7,8,10],"mixolydian":[0,2,4,5,7,9,10]}
# name, root midi, mode, chord degrees, seconds per chord, soft notes?, seed
SET=[("ambient-1",50,"ionian",[0,3,5,4],28,True,11),("ambient-2",45,"aeolian",[0,5,2,6],32,False,22),("ambient-3",53,"lydian",[0,1,4,0],30,True,33),
     ("ambient-4",48,"dorian",[0,3,0,6],34,False,44),("ambient-5",43,"ionian",[0,4,3,5],30,True,55),("ambient-6",52,"mixolydian",[0,6,3,0],33,False,66)]
hz=lambda m:440*2**((m-69)/12)
def smooth(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def render(spec):
    name,root,mode,prog,cs,notes,seed=spec; r=np.random.default_rng(seed); sc=MODES[mode]; N=(LEN+4)*SR; out=np.zeros((2,N),np.float32)
    deg=lambda d:sc[d%7]+12*(d//7)
    def add(f,t0,dur,atk,rel,amp,pan,parts,wob):
        i0=int(t0*SR); n=min(int((dur+rel)*SR),N-i0)
        if n<=0: return
        t=np.arange(n,dtype=np.float32)/SR; env=smooth(t/atk)*(1-smooth((t-dur)/rel)); 
        for ch,g in ((0,np.cos((pan+1)*np.pi/4)),(1,np.sin((pan+1)*np.pi/4))):
            s=np.zeros(n,np.float32)
            for k,a in parts:
                ff=f*k*2**(r.uniform(-wob,wob)/1200); lf=r.uniform(.03,.09); s+=a*np.sin(2*np.pi*ff*t+r.uniform(0,6.28),dtype=np.float32)*(1-.35*(.5+.5*np.sin(2*np.pi*lf*t+r.uniform(0,6.28),dtype=np.float32)))
            out[ch,i0:i0+n]+=(amp*g)*env*s
    t=0; k=0; chords=[]
    while t<LEN-8:
        d=prog[k%len(prog)]; dur=min(cs,LEN-t)
        vo=[]
        for s in ([0,2,4,8] if k%2 else [0,2,4,6]):
            m=root+deg(d+s)
            while m>root+22: m-=12
            while m<root+4: m+=12
            vo.append(m)
        vo=sorted(set(vo)); vo=[m for i,m in enumerate(vo) if not (i and m-vo[i-1]==1) ]   # no semitone clashes inside a chord
        chords.append((t,{m%12 for m in vo}|{(root+deg(d))%12}))
        for i,m in enumerate(vo): add(hz(m),t,dur,11,11,.16,(i-1.5)*.4,[(1,1),(1.0012,.28),(2,.4),(3,.2),(4,.12),(5,.05),(6,.04)],1.5)
        b=root+deg(d)-12
        while b>root-3: b-=12
        add(hz(b),t,dur,9,12,.2,0,[(1,1),(2,.3),(3,.06)],2)
        t+=cs; k+=1
    if notes:                                   # single soft notes, each swelling in over 0.35 s, 7 to 15 s apart
        t=20; penta=[0,1,2,4,5]
        while t<LEN-25:
            now=[c for a,c in chords if a-2<=t+6 and t<a+cs+9]                      # only notes that sit well with every chord sounding
            ok=[m for m in (root+12+deg(q) for q in penta) if all((m-p)%12 not in (1,11) for c in now for p in c)]
            if ok: add(hz(int(r.choice(ok))),t,.6,.35,6,.05*r.uniform(.7,1),r.uniform(-.5,.5),[(1,1),(2,.12)],2); t+=r.uniform(7,15)
    air=sosfilt(butter(2,[500,2600],"band",fs=SR,output="sos"),r.standard_normal((2,N))).astype(np.float32); air*=.012*(.6+.4*np.sin(2*np.pi*.021*np.arange(N)/SR)); out+=air   # a faint breath of filtered noise
    n=int(7*SR); tt=np.arange(n)/SR; wet=np.zeros_like(out)
    for c in (0,1):
        ir=r.standard_normal(n)*np.exp(-tt/1.7)*smooth(tt/.06); ir=sosfilt(butter(2,3500,"low",fs=SR,output="sos"),ir); ir/=np.sqrt((ir**2).sum())
        wet[c]=fftconvolve(out[c],ir.astype(np.float32))[:N]
    x=out*.55+wet*.6; x=sosfilt(butter(1,4500,"low",fs=SR,output="sos"),x); x=sosfilt(butter(2,45,"high",fs=SR,output="sos"),x)[:,:LEN*SR]
    T=np.arange(x.shape[1])/SR; x*=smooth(T/8)*smooth((LEN-T)/10); x*=.5/np.abs(x).max()
    p=subprocess.Popen(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","2","-i","-",f"{name}.wav"],stdin=subprocess.PIPE); p.communicate(x.T.astype("<f4").tobytes())
if __name__=="__main__": render(SET[int(sys.argv[1])])
