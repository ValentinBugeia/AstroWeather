// Orbites suivies. Stations : trajectoires officielles des exploitants, manœuvres prévues comprises, par tranches de 6 h (CelesTrak).
// Sinon, et pour Hubble : orbite simple. En dernier recours : la copie gardée sur le disque.
const fs=require('fs'),path=require('path');
const IDS=[25544,48274,20580],PLAN={25544:'iss',48274:'css'},AGE=6*36e5,MIN=2*36e5,SLOT=MIN+5*6e4,LAST=40*6e4,RETRY=15*6e4,D=864e5; // CelesTrak demande de ne pas revenir plus souvent que toutes les 2 h
const sum=l=>[...l.slice(0,68)].reduce((a,c)=>a+(c==='-'?1:+c||0),0)%10;
const epoch=s=>{const y=+s.l1.slice(18,20);return Date.UTC(y<57?2000+y:1900+y,0,1)+(+s.l1.slice(20,32)-1)*D};
function parse(id,txt){const L=String(txt).split(/\r?\n/).map(x=>x.trimEnd()),o=[];
  for(let i=0;i<L.length-1;i++)if(/^1 /.test(L[i])){const l1=L[i],l2=L[i+1];if(!/^2 /.test(l2)||![l1,l2].every(l=>l.length===69&&+l.slice(2,7)===id&&sum(l)===+l[68]))throw Error('orbite invalide');o.push({id,l1,l2})}
  o.sort((a,b)=>epoch(a)-epoch(b));if(!o.length||!(epoch(o[0])<Date.now()+D/4))throw Error('orbite absente ou future');return o.slice(0,200)}
// Refus du service (et non simple panne de réseau) : ne pas redemander cette adresse avant 2 h
const hold={},get=async u=>{if(Date.now()-hold[u]<MIN)throw Error('en pause après un refus');const r=await fetch(u,{signal:AbortSignal.timeout(15000)});if(!r.ok){hold[u]=Date.now();throw Error(r.status)}return r.text()},C='https://celestrak.org/NORAD/elements/';
// plan : la trajectoire officielle ou rien, pour ne pas remplacer un bon plan de vol par une orbite plus grossière
async function one(id,plan){
  const ways=[()=>get(`${C}gp.php?CATNR=${id}&FORMAT=TLE`)];
  if(PLAN[id])ways.unshift(async()=>{const t=await get(`${C}supplemental/sup-gp.php?FILE=${PLAN[id]}&FORMAT=TLE`),o=parse(id,t);if(epoch(o.at(-1))<Date.now())throw Error('trajectoire dépassée');return t});
  if(plan)ways.length=1;
  else if(id===25544)ways.push(()=>get('https://live.ariss.org/iss.txt'));
  if(!plan)ways.push(async()=>{const j=JSON.parse(await get('https://tle.ivanstanojevic.me/api/tle/'+id));return j.line1+'\n'+j.line2});
  for(const w of ways)try{return parse(id,await w())}catch(e){console.warn('orbite',id,e.message)}
  throw Error('orbite indisponible');
}
// Dernier jour avant un passage : vérifications toutes les 2 h 05, comptées à rebours pour que la dernière tombe 40 min avant
function due(near,id,at,now){
  const t=near.filter(x=>x.id===id&&x.t>now&&x.t-now<D+LAST).map(x=>x.t).sort((a,b)=>a-b)[0];if(!t)return false;
  const end=t-LAST,b=end-Math.max(0,Math.ceil((end-now)/SLOT))*SLOT;return b-at>=MIN||now-at>=MIN+SLOT;
}
let tried=0,quick=0,busy=null;
async function load(dir,near=[]){
  const f=path.join(dir,'orbites.json'),of=(l,i)=>l.filter(s=>s.id===i),full=l=>IDS.every(i=>of(l,i).length);let old={at:0,sats:[],on:{}};
  try{const j=JSON.parse(fs.readFileSync(f,'utf8'));if(j.v===2)old={v:2,at:+j.at||0,on:Object.fromEntries(IDS.map(i=>[i,+j.on?.[i]||+j.at||0])),sats:IDS.flatMap(i=>{try{return parse(i,of(j.sats,i).map(s=>s.l1+'\n'+s.l2).join('\n'))}catch{return[]}})}}catch{}
  const now=Date.now(),save=n=>{try{fs.writeFileSync(f+'.tmp',JSON.stringify(n));fs.renameSync(f+'.tmp',f)}catch(e){console.warn('orbites non gardées',e.message)}return n},planned=id=>PLAN[id]&&of(old.sats,id).length>1&&epoch(of(old.sats,id).at(-1))>now;
  if(old.at<=now&&now-old.at<AGE&&full(old.sats)){
    const ids=IDS.filter(i=>PLAN[i]&&due(near,i,old.on[i],now));if(!ids.length||now-quick<2*RETRY)return old;
    quick=now;const r=await Promise.allSettled(ids.map(i=>one(i,planned(i)))),got=ids.map((i,k)=>r[k].status==='fulfilled'?[i,r[k].value]:null).filter(Boolean);if(!got.length)return old;
    return save({...old,on:{...old.on,...Object.fromEntries(got.map(([i])=>[i,now]))},sats:IDS.flatMap(i=>got.find(g=>g[0]===i)?.[1]||of(old.sats,i))});
  }
  if(now-tried<RETRY)return old;
  tried=now;const r=await Promise.allSettled(IDS.map(async id=>{if(planned(id)&&now>=old.on[id]&&now-old.on[id]<MIN)throw Error('relevée il y a moins de 2 h');return one(id)})),ok=r.map(x=>x.status==='fulfilled'?x.value:null);
  if(!ok.some(Boolean))return old;
  const keep=(id,i)=>!ok[i]||ok[i].length===1&&planned(id);
  return save({v:2,at:now,on:Object.fromEntries(IDS.map((id,i)=>[id,keep(id,i)?old.on[id]||0:now])),sats:IDS.flatMap((id,i)=>keep(id,i)?of(old.sats,id):ok[i])});
}
module.exports={parse,epoch,due,orbits:(dir,near)=>busy||=load(dir,(Array.isArray(near)?near:[]).slice(0,20).filter(x=>PLAN[x?.id]&&Number.isFinite(x.t))).finally(()=>busy=null)};
