"""pierce.py FILES: A-weighted share of the band 800-5000 Hz, how strong its strongest narrow tone is, and how pure (tone against the rest of the band)"""
import sys,numpy as np
from scipy.io import wavfile
def load(p):
    if p.endswith('.f32'): return 44100,np.fromfile(p,np.float32).reshape(-1,2).mean(1)
    r,x=wavfile.read(p,mmap=True);x=x.astype(np.float32); return r,(x.mean(1) if x.ndim>1 else x)
for p in sys.argv[1:]:
    r,x=load(p);x=x[:240*r];n=8192;h=n//2;w=np.hanning(n);F=np.fft.rfftfreq(n,1/r)
    X=np.array([np.abs(np.fft.rfft(x[i:i+n]*w))**2 for i in range(0,len(x)-n,h)]).T+1e-12
    f2=F**2;A=(12194**2*f2**2/((f2+20.6**2)*np.sqrt((f2+107.7**2)*(f2+737.9**2))*(f2+12194**2)+1e-9))**2*1.585
    X*=A[:,None];tot=X.sum(0);k=(F>800)&(F<5000);band=X[k].sum(0)
    B=np.array([X[slice(*np.searchsorted(F,[440*2**((m-69.45)/12),440*2**((m-68.55)/12)]))].sum(0) for m in range(80,109)]);s=B.max(0)
    q=tot>np.median(tot)/60;d=lambda v:10*np.log10(v)
    a=d(s/tot)[q]
    print('/'.join(p.split('/')[-3:])[:44].ljust(45),'band',round(float(np.median(d(band/tot)[q])),1),'top tone',round(float(np.median(a)),1),'worst tenth',round(float(np.percentile(a,90)),1),'over -8dB',f'{(a>-8).mean():.0%}')
