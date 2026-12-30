// Orbites suivies. Stations : trajectoires officielles des exploitants, manœuvres prévues comprises, par tranches de 6 h (CelesTrak).
// Sinon, et pour Hubble : orbite simple. En dernier recours : la copie gardée sur le disque.
const fs=require('fs'),path=require('path');
const IDS=[25544,48274,20580],PLAN={25544:'iss',48274:'css'},AGE=6*36e5,RETRY=15*6e4,D=864e5; // CelesTrak demande de ne pas revenir plus souvent que toutes les 2 h
const sum=l=>[...l.slice(0,68)].reduce((a,c)=>a+(c==='-'?1:+c||0),0)%10;
const epoch=s=>{const y=+s.l1.slice(18,20);return Date.UTC(y<57?2000+y:1900+y,0,1)+(+s.l1.slice(20,32)-1)*D};
function parse(id,txt){const L=String(txt).split(/\r?\n/).map(x=>x.trimEnd()),o=[];
  for(let i=0;i<L.length-1;i++)if(/^1 /.test(L[i])){const l1=L[i],l2=L[i+1];if(!/^2 /.test(l2)||![l1,l2].every(l=>l.length===69&&+l.slice(2,7)===id&&sum(l)===+l[68]))throw Error('orbite invalide');o.push({id,l1,l2})}
  o.sort((a,b)=>epoch(a)-epoch(b));if(!o.length||!(epoch(o[0])<Date.now()+D/4))throw Error('orbite absente ou future');return o.slice(0,200)}
const get=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error(r.status);return r.text()},C='https://celestrak.org/NORAD/elements/';
async function one(id){
  const ways=[()=>get(`${C}gp.php?CATNR=${id}&FORMAT=TLE`)];
  if(PLAN[id])ways.unshift(async()=>{const t=await get(`${C}supplemental/sup-gp.php?FILE=${PLAN[id]}&FORMAT=TLE`),o=parse(id,t);if(epoch(o.at(-1))<Date.now())throw Error('trajectoire dépassée');return t});
  if(id===25544)ways.push(()=>get('https://live.ariss.org/iss.txt'));
  ways.push(async()=>{const j=JSON.parse(await get('https://tle.ivanstanojevic.me/api/tle/'+id));return j.line1+'\n'+j.line2});
  for(const w of ways)try{return parse(id,await w())}catch(e){console.warn('orbite',id,e.message)}
  throw Error('orbite indisponible');
}
let tried=0,busy=null;
async function load(dir){
  const f=path.join(dir,'orbites.json'),of=(l,i)=>l.filter(s=>s.id===i),full=l=>IDS.every(i=>of(l,i).length);let old={at:0,sats:[]};
  try{const j=JSON.parse(fs.readFileSync(f,'utf8'));if(j.v===2)old={v:2,at:+j.at||0,sats:IDS.flatMap(i=>{try{return parse(i,of(j.sats,i).map(s=>s.l1+'\n'+s.l2).join('\n'))}catch{return[]}})}}catch{}
  if(old.at<=Date.now()&&Date.now()-old.at<AGE&&full(old.sats)||Date.now()-tried<RETRY)return old;
  tried=Date.now();const r=await Promise.allSettled(IDS.map(one)),ok=r.map(x=>x.status==='fulfilled'?x.value:null);
  if(!ok.some(Boolean))return old;
  const n={v:2,at:Date.now(),sats:IDS.flatMap((id,i)=>ok[i]||of(old.sats,id))};
  try{fs.writeFileSync(f+'.tmp',JSON.stringify(n));fs.renameSync(f+'.tmp',f)}catch(e){console.warn('orbites non gardées',e.message)}
  return n;
}
module.exports={parse,epoch,orbits:dir=>busy||=load(dir).finally(()=>busy=null)};
