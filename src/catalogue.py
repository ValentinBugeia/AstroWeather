"""Ajoute à vendor/catalogue.txt les numéros Messier, Caldwell, Sharpless (Sh2) et van den Bergh (vdB).
Source : catalogue de Stellarium (GPL-2.0-or-later). Usage : python3 src/catalogue.py catalog.txt names.dat"""
import re,sys,math
OUT='vendor/catalogue.txt'
FR={'Sh2-101':'Tulipe','Sh2-155':'Grotte','Sh2-129':'Chauve-souris','Sh2-132':'Lion','Sh2-157':'Pince de homard','Sh2-308':'Tête de dauphin','C41':'Hyades'}
# Même objet que la cible proposée, sous un numéro que Stellarium range ailleurs
MOVE={('C','49'):'Rosette (NGC 2237)',('C','50'):'Rosette (NGC 2237)',('Sh2','275'):'Rosette (NGC 2237)',('Sh2','252'):'Tête de singe (NGC 2174)',('C','14'):'Double amas de Persée'}
rows=[l.rstrip('\n').split('\t') for l in open(sys.argv[1],encoding='utf8') if l[:1].isdigit()]
names={}
for l in open(sys.argv[2],encoding='utf8'):
    m=re.match(r'(NGC|IC|M|C|SH2|VDB)\s+(\S+)\s+_\("(.+?)"\)',l)
    if m:names.setdefault((m[1],m[2]),[]).append(re.sub(r'^The ','',m[3]))
lines=[l for l in open(OUT,encoding='utf8').read().split('\n') if l and not l.startswith(('Sh2-','vdB ','C ')) and '|+' not in l]
lines=[re.sub(r' ?~.*?~','',l) for l in lines]
for v in dict.fromkeys(MOVE.values()): # cible proposée encore sans autres noms
    if not any(l.startswith('='+v+'|') for l in lines):lines.insert(0,f'={v}||1')
idx={}
for i,l in enumerate(lines):
    head=l.split('|');txt=' '.join([head[0],head[1]] if l[0]=='=' else [head[0],head[5],head[6]])
    for k,n in re.findall(r'\b(NGC|IC|M|Sh2) ?-?0*(\d+)\b',txt):idx.setdefault((k,n),[]).append(i)
G={'G','GX','GC','OC','CL','SA','SC','RN'}
def kind(t,sh,vdb):
    t=t.upper()
    if sh:return'n'
    if vdb:return'a'
    if t.startswith('G') and t not in('GC','GNE') or t in('IG','AGX','RG','QSO'):return'g'
    return'a' if t in('GC','OC','CL','SA','SC','RN') else'n'
add={};new=[];seen=set()
for r in rows:
    r+=['']*(45-len(r));N=lambda j:(r[j].strip() or '0')
    ngc,ic,m,c,sh,vdb=(N(j) for j in(16,17,18,19,21,22))
    if m==c==sh==vdb=='0':continue
    tags=[(k,v) for k,v in(('M',m),('C',c),('Sh2',sh),('vdB',vdb)) if v!='0']
    for t in[t for t in tags if t in MOVE]:
        i=next(i for i,l in enumerate(lines) if l.startswith('='+MOVE[t]+'|'));add.setdefault(i,[[],[]]);add[i][0]+=[t] if t not in add[i][0] else[];tags.remove(t)
    if not tags:continue
    com=[]
    for k,v in(('NGC',ngc),('IC',ic),('M',m),('C',c),('SH2',sh),('VDB',vdb)):
        for x in names.get((k,v),[]):
            if x not in com:com.append(x)
    hit=[]
    for k in(('M',m),('NGC',ngc),('IC',ic)):
        if k[1]!='0' and k in idx:hit=idx[k];break
    if hit:
        for i in hit:add.setdefault(i,[[],[]]);add[i][0]+=[t for t in tags if t not in add[i][0]];add[i][1]+=[x for x in com if x not in add[i][1]]
        continue
    ra,de=float(r[1])/15,float(r[2]);a,b=float(N(7)),float(N(8))
    id=f'Sh2-{sh}' if sh!='0' else f'vdB {vdb}' if vdb!='0' else(f'NGC {ngc}' if ngc!='0' else f'IC {ic}' if ic!='0' else f'C {c}' if c!='0' else f'M {m}')
    if id in seen:continue
    seen.add(id);fr=FR.get(id.replace(' ',''))
    al=' '.join([f'{k} {v}' for k,v in tags]+([f'NGC {ngc}'] if ngc!='0' else[])+([f'IC {ic}'] if ic!='0' else[])+com)
    new.append(f"{id}|{ra:.3f}|{de:.2f}|{kind(r[5].strip(),sh!='0',vdb!='0')}|{a or 10:g}|{fr or(com[0] if com else'')}|+{al}|{round(b/a,2) if a and b else 1:g}")
for i,(t,c) in add.items():
    h=lines[i].split('|');s=' ~'+' '.join(f'{k} {v}' for k,v in t)+';'+';'.join(c)+'~';j=1 if h[0][0]=='=' else 6
    h[j]+=s;lines[i]='|'.join(h)
open(OUT,'w',encoding='utf8').write('\n'.join(lines+new)+'\n')
allt=[t for t,_ in add.values()];al=' '.join(l.split('|')[6] for l in new)
for k,mx in(('M',110),('C',109),('Sh2',313),('vdB',158)):
    have={int(v) for t in allt for x,v in t if x==k}|{int(v) for v in re.findall(rf'(?:^|[ +]){k} (\d+)',al)}
    print(k,len(have),'manquants',sorted(set(range(1,mx+1))-have)[:20])
print(len(new),'objets ajoutés')
