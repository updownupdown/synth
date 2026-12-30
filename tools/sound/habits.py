"""Harmonic habits of the songs, for the music between them (src/audio/core/harmonist.ts).

    python3 habits.py ../../src/audio/songs.json ../../src/audio/arcs.json BASS ../../src/audio/habits.json

Shares of time by root, how long a harmony stays, how the bass moves, and chords a song plays in a way of its own.
Never an order of notes. BASS holds one SONG.json with the share of the time the recording's bass spends on each of
the twelve notes above the key note (the lowest strong note every half second); the shares meet half-way between that
and the chords the app has, because either reading alone has gaps."""
import json,sys,math,os
from collections import defaultdict
mod=lambda a:a%12
def root(bass,notes):
    T={mod(x) for x in [bass,*notes]}; best=None
    for r in T:
        has=lambda k:mod(r+k) in T
        s=(3 if has(7) else 0)+(2 if has(4) or has(3) else 0)+(1.6 if mod(bass)==r else 0)+(.4 if has(10) or has(11) else 0)+(.2 if has(2) else 0)-(1 if has(4) and has(3) else 0)
        if len(T)==1: s=9
        if best is None or s>best[0]: best=(s,r)
    return best[1]
# read by hand from the recording: one chord under a tune that had been taken for chords
STAY={'dont-bother':13}
def main(S,A,heard,out):
    res={}
    for s in S:
        h0=s['harmony']; arc=A.get(s['id']); parts=[]
        if arc:
            for st in arc['steps']:
                sc=st['scene']; h={**h0,**((arc.get('colors') or {}).get(sc,{}) if isinstance(sc,str) else (s['scenes'][sc].get('harmony') or {}))}; parts.append((st['sec'],h))
        else:
            for sc in s['scenes']: parts.append((sc['dur'],{**h0,**(sc.get('harmony') or {})}))
        share=defaultdict(float); col=defaultdict(float); move=defaultdict(float); logs=wt=0; scale=set(h0['scale']); fast=0
        for sec,h in parts:
            C=h['chords']; hold=sum(h['hold'])/2
            w=[(c.get('sec') or hold) if h.get('loop') else (c.get('weight') or 1) for c in C]; W=sum(w)
            R=[root(c['bass'],c['notes']) for c in C]
            for c,x,r in zip(C,w,R):
                share[r]+=sec*x/W; col[(r,mod(c['bass']),tuple(sorted({mod(n) for n in c['notes']}-{mod(c['bass'])})))]+=sec*x/W
            # how long a root stays: what follows on the same root and bass counts as the same harmony
            for i,(c,x) in enumerate(zip(C,w)):
                d=c.get('sec') or hold; to=c.get('to') or [C[j].get('weight') or 1 if j!=i else 0 for j in range(len(C))]; t=sum(max(0,v) for v in to) or 1
                stay=sum(max(0,v) for j,v in enumerate(to) if j<len(C) and R[j]==R[i] and mod(C[j]['bass'])==mod(c['bass']))/t
                if len(C)==1: stay=0.5
                d=d/max(.34,1-stay); n=sec*x/W/d; logs+=n*math.log(d); wt+=n
                for j,v in enumerate(to):
                    if j<len(C) and v>0:
                        b=mod(C[j]['bass']-c['bass'])
                        if b: move[b]+=n*v/t
        T=sum(share.values()); M=sum(move.values()) or 1
        own=[(k,v/T) for k,v in sorted(col.items(),key=lambda q:-q[1])]
        ok=lambda k:all(x in scale for x in [k[1],*k[2]]) and not any(mod(a-b)==1 for a in [k[1],*k[2]] for b in [k[1],*k[2]]) and len(k[2])>=2
        app={r:v/T for r,v in share.items() if r in scale}; f=f"{heard}/{s['id']}.json"
        low=dict(enumerate(json.load(open(f)))) if os.path.exists(f) else {}
        both={r:(.5*app.get(r,0)+.5*low[r] if low else app.get(r,0)) for r in sorted(scale)}; T2=sum(both.values()) or 1
        res[s['id']]={'stay':STAY.get(s['id'],round(min(30,math.exp(logs/wt)),1)),'share':{str(k):round(v/T2,2) for k,v in both.items() if v/T2>=.03},
          'move':{str(k):round(v/M,2) for k,v in sorted(move.items()) if v/M>=.08},
          'own':[{'root':k[0],'bass':k[1],'notes':list(k[2]),'share':round(v,2)} for k,v in own if v>=.06 and ok(k)][:5]}
    # a low figure that a song plays under a chord that stays: in bars of its shortest note
    for s in S:
        for c in ((A.get(s['id']) or {}).get('colors') or {}).values():
            f=next((q['figure'] for q in c['chords'] if q.get('figure')),None)
            if f: one=min(q['sec'] for q in f); res[s['id']]['figure']=[{'bass':q['bass'],'bars':round(q['sec']/one)} for q in f]; break
    open(out,'w').write('{\n'+',\n'.join(f'{json.dumps(k)}:'+json.dumps(v,separators=(',',':')) for k,v in res.items())+'\n}\n')
    return res
if __name__=='__main__': main(json.load(open(sys.argv[1])),json.load(open(sys.argv[2])),sys.argv[3],sys.argv[4])
