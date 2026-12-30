"""rubs.py DIR [ids]: from the written notes: share of the time that two held notes rub (a semitone or a minor ninth apart), and how long high held notes stay"""
import json,sys,glob,os
import numpy as np
HELD={'drone','pad','swell'}
def one(f,sec=240):
    d=json.load(open(f));role={l[0]:(l[1],l[2],l[3]) for l in d['layers']}
    T=np.arange(5,sec-5,.25);on=[]
    for t,lid,m,dur,vel,lev,rel in d['notes']:
        r=role.get(lid)
        if not r or r[1] not in HELD: continue
        if r[0] in('sub','air','drum'): continue
        on.append((t+.5,t+dur+.3*rel,m,lev,lid))
    top=max((o[3] for o in on),default=0);on=[o for o in on if o[3]>top-14]
    rub=np.zeros(len(T),int);hi=np.zeros(len(T),bool);who={}
    for k,t in enumerate(T):
        s=[o for o in on if o[0]<=t<o[1]]
        ms=[(o[2],o[4]) for o in s if o[2]>=48]
        pr=set()
        for i,a in enumerate(ms):
            for b in ms[i+1:]:
                if abs(a[0]-b[0]) in(1,) or (abs(a[0]-b[0])==13): pr.add(tuple(sorted((a[0],b[0]))));
        rub[k]=len(pr)
        h=[o for o in s if o[2]>=79 and o[3]>top-9]
        hi[k]=bool(h)
        for o in h: who[o[4]]=who.get(o[4],0)+1
    best=c=0
    for q in hi: c=c+1 if q else 0;best=max(best,c)
    return dict(rub=float((rub>0).mean()),pairs=float(rub.mean()),high=float(hi.mean()),stay=best*.25,who=max(who,key=who.get) if who else '-',mix=d['mix'])
if __name__=='__main__':
    ids=sys.argv[2:];R=[(os.path.basename(f)[:-5],one(f)) for f in sorted(glob.glob(sys.argv[1]+'/*.json')) if not ids or os.path.basename(f)[:-5] in ids]
    R.sort(key=lambda q:-q[1]['pairs'])
    print('places',len(R),'rub over 40% of the time',sum(r['rub']>.4 for _,r in R),'high held over 60%',sum(r['high']>.6 for _,r in R),'mean rub %.2f pairs %.2f high %.2f'%tuple(np.mean([[r['rub'],r['pairs'],r['high']] for _,r in R],0)))
    n=45 if not ids else 99
    for i,r in R[:n]: print(f"{i:30s} rub {r['rub']:.2f} pairs {r['pairs']:.1f} high {r['high']:.2f} stay {r['stay']:.0f} {r['who']:14s}",{k:round(v,2) for k,v in list(r['mix'].items())[:3]})
