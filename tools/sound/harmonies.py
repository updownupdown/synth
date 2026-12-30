"""python3 harmonies.py FILE.json : what the harmonies are like, over all places and seeds. V=1 prints every place."""
import json,sys
from collections import Counter
from statistics import median
def cls(c): return (c['bass'],frozenset([c['bass'],*c['notes']]))
def ap(a,b): return min((a-b)%12,(b-a)%12)
def one(run):
    C=[]
    for c in run:                                # what is written twice in a row is one harmony that stays
        if C and cls(C[-1])==cls(c): C[-1]={**C[-1],'dur':C[-1]['dur']+c['dur']}
        else: C.append(dict(c))
    tot=sum(c['dur'] for c in C); T=C[-1]['t']+C[-1]['dur']
    r={}
    # a change = another bass or another root set; a held note that resolves over the same bass is the same harmony
    H=[]
    for c in C:
        if H and H[-1]['bass']==c['bass'] and len(cls(H[-1])[1]^cls(c)[1])<=2: H[-1]={**H[-1],'dur':H[-1]['dur']+c['dur'],'notes':c['notes']}
        else: H.append(dict(c))
    d=[c['dur'] for c in H]
    r['n']=len(H); r['med']=median(d); r['short']=sum(x for x in d if x<5)/tot
    sc=[set(c['scale']) for c in C]
    r['out']=sum(c['dur'] for c,s in zip(C,sc) if not cls(c)[1]<=s)/tot
    P=[cls(c) for c in H]
    r['pp']=sum(P[i]==P[i-2] and P[i-1]==P[i-3] for i in range(3,len(P)))/max(1,len(P)-3)
    r['kinds']=len(set(P))
    w=[tuple(P[i:i+4]) for i in range(len(P)-3)]; seen=set(); new=0
    for x in w: new+=x not in seen; seen.add(x)
    r['fresh']=new/max(1,len(w))                 # share of four-chord stretches not heard before in this session
    home=[c['bass']==c['tonic'] and (c['tonic']+7)%12 in cls(c)[1] for c in H]
    r['home']=sum(c['dur'] for c,h in zip(H,home) if h)/tot
    ar=sum(home[i] and not home[i-1] for i in range(1,len(H))); r['arr']=ar/(tot/60)
    gaps=[];t=0
    for c,h in zip(H,home):
        if h: gaps.append(t); t=0
        else: t+=c['dur']
    gaps.append(t); r['away']=max(gaps)
    mv=[];bs=[];sh=[]
    for a,b in zip(H,H[1:]):
        A,B=cls(a)[1],cls(b)[1]; mv.append(sum(min(ap(x,y) for y in A) for x in B)/len(B)); bs.append(ap(a['bass'],b['bass'])); sh.append(len(A&B))
    r['move']=sum(mv)/max(1,len(mv)); r['trit']=sum(b==6 for b in bs)/max(1,len(bs)); r['shared']=sum(sh)/max(1,len(sh))
    r['rub']=sum(c['dur'] for c in C if any(ap(x,y)==1 for x in cls(c)[1] for y in cls(c)[1] if x!=y))/tot
    r['seq']=tuple(P[:8])
    return r
if __name__=='__main__':
    keys=['med','short','out','pp','kinds','fresh','home','arr','away','move','shared','trit','rub']
    for f in sys.argv[1:]:
        D=json.load(open(f)); print('==',f); allr=[]
        rows=[]
        for id,p in D.items():
            R=[one(x) for x in p['runs']]; first=len({r['seq'] for r in R})/len(R)
            v={k:sum(r[k] for r in R)/len(R) for k in keys}; v['first']=first; rows.append((id,v))
        print(' '*28,' '.join(f'{k:>6}' for k in keys+['first']))
        if '-v' in sys.argv or True:
            import os
            if os.environ.get('V'):
                for id,v in rows: print(f'{id[:28]:28}',' '.join(f'{v[k]:6.2f}' for k in keys+['first']))
        for g,t in (('named',lambda i:not i.startswith('spot')),('between',lambda i:i.startswith('spot')),('all',lambda i:True)):
            q=[v for i,v in rows if t(i)]
            if q: print(f'{g:28}',' '.join(f'{sum(v[k] for v in q)/len(q):6.2f}' for k in keys+['first']))
