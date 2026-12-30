// Orbites des satellites suivis (ISS, station chinoise, Hubble) : CelesTrak, service de secours sinon, puis dernière copie sur le disque.
const fs=require('fs'),path=require('path');
const IDS=[25544,48274,20580],AGE=6*36e5,RETRY=15*6e4; // CelesTrak demande de ne pas revenir plus souvent que toutes les 2 h
const sum=l=>[...l.slice(0,68)].reduce((a,c)=>a+(c==='-'?1:+c||0),0)%10;
function parse(id,txt){const L=String(txt).split(/\r?\n/).map(x=>x.trimEnd()),l1=L.find(x=>/^1 /.test(x)),l2=L.find(x=>/^2 /.test(x));
  if(![l1,l2].every(l=>l?.length===69&&+l.slice(2,7)===id&&sum(l)===+l[68]))throw Error('orbite invalide');
  // le service de secours donne parfois une orbite prévue pour plus tard : inutilisable maintenant
  const y=+l1.slice(18,20),t=Date.UTC(y<57?2000+y:1900+y,0,1)+(+l1.slice(20,32)-1)*864e5;if(!(t<Date.now()+864e5))throw Error('orbite future');return{id,l1,l2}}
const get=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error(r.status);return r};
async function one(id){
  try{return parse(id,await(await get(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${id}&FORMAT=TLE`)).text())}
  catch(e){console.warn('orbite',id,e.message);if(id===25544)try{return parse(id,await(await get('https://live.ariss.org/iss.txt')).text())}catch{}
    const j=await(await get('https://tle.ivanstanojevic.me/api/tle/'+id)).json();return parse(id,j.line1+'\n'+j.line2)}
}
let tried=0,busy=null;
async function load(dir){
  const f=path.join(dir,'orbites.json');let old={at:0,sats:[]};
  try{const j=JSON.parse(fs.readFileSync(f,'utf8'));old={at:+j.at||0,sats:j.sats.map(s=>parse(s.id,s.l1+'\n'+s.l2))}}catch{}
  if(old.at<=Date.now()&&Date.now()-old.at<AGE&&old.sats.length===IDS.length||Date.now()-tried<RETRY)return old;
  tried=Date.now();const r=await Promise.allSettled(IDS.map(one)),ok=r.filter(x=>x.status==='fulfilled').map(x=>x.value);
  if(!ok.length)return old;
  const n={at:Date.now(),sats:IDS.map(i=>ok.find(s=>s.id===i)||old.sats.find(s=>s.id===i)).filter(Boolean)};
  try{fs.writeFileSync(f+'.tmp',JSON.stringify(n));fs.renameSync(f+'.tmp',f)}catch(e){console.warn('orbites non gardées',e.message)}
  return n;
}
module.exports={parse,orbits:dir=>busy||=load(dir).finally(()=>busy=null)};
