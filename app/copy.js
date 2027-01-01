// Transfert des images FITS du Seestar vers le PC. Lecture seule côté Seestar : rien n'y est jamais effacé ni modifié.
const fs=require('fs'),fp=fs.promises,path=require('path'),net=require('net'),{execFile}=require('child_process'),{Transform}=require('stream'),{pipeline}=require('stream/promises');
const WORK='MyWorks',SHARE='EMMC Images',FIT=/\.fits?$/i,win=process.platform==='win32';
const isDir=p=>fp.stat(p).then(s=>s.isDirectory(),()=>false);
const within=(ms,p,v)=>{let t;return Promise.race([p,new Promise(r=>t=setTimeout(r,ms,v))]).finally(()=>clearTimeout(t))};
const run=(c,a,ms=15000)=>new Promise(r=>{const k=execFile(c,a,{timeout:ms,windowsHide:true},(e,out)=>r(e?null:String(out)));k.stdin?.end()});
const okHost=h=>/^[a-z0-9]([a-z0-9.-]{0,60}[a-z0-9])?$/i.test(h);
// Port du partage de fichiers ouvert ? Évite de longues attentes sur une adresse muette
const open445=h=>new Promise(r=>{const s=net.connect({host:h,port:445}),end=v=>{s.destroy();r(v)};s.setTimeout(2000,()=>end(false));s.on('connect',()=>end(true)).on('error',()=>end(false))});

// Le dossier MyWorks, qu'on donne le disque, le partage ou MyWorks lui-même
async function works(p){for(const q of[p,path.join(p,WORK),path.join(p,SHARE,WORK)])if(path.basename(q).toLowerCase()===WORK.toLowerCase()&&await isDir(q))return q;return null}
async function usb(){
  let roots=[];
  if(win)roots=[...'DEFGHIJKLMNOPQRSTUVWXYZ'].map(l=>l+':\\');
  else for(const b of['/media','/run/media','/mnt'])for(const a of await fp.readdir(b).catch(()=>[])){const d=path.join(b,a);roots.push(d);for(const c of await fp.readdir(d).catch(()=>[]))roots.push(path.join(d,c))}
  return(await Promise.all(roots.map(r=>within(4000,works(r).catch(()=>null),null)))).find(Boolean)||null;
}
async function share(h){
  if(!await open445(h))return null;
  if(win){
    const at=s=>within(15000,works(`\\\\${h}\\${s}`).catch(()=>null),null),w=await at(SHARE);if(w)return w;
    // autre nom de partage selon le modèle : on lit la liste
    const o=await run('net',['view','\\\\'+h]);for(const l of(o||'').split(/\r?\n/)){const m=l.match(/^(\S.*?)\s{2,}(Disque|Disk)\b/i);if(m){const r=await at(m[1]);if(r)return r}}
    return null;
  }
  const g=path.join('/run/user',String(process.getuid()),'gvfs'),seek=async()=>{for(const d of await fp.readdir(g).catch(()=>[]))if(d.startsWith('smb-share:')&&d.toLowerCase().includes('server='+h.toLowerCase()+',')){const r=await works(path.join(g,d));if(r)return r}return null};
  const had=await seek();if(had)return had;
  const names=[SHARE],l=await run('gio',['list',`smb://${h}/`]);for(const n of(l||'').split('\n'))if(n.trim()&&!names.includes(n.trim()))names.push(n.trim());
  for(const n of names){await run('gio',['mount','-a',`smb://${h}/${encodeURIComponent(n)}`]);const r=await seek();if(r)return r}
  return null;
}
async function find(host){
  const u=await usb();if(u)return{dir:u,via:'USB'};
  const L=[...new Set([host,'seestar','seestar.local','10.0.0.1'].filter(h=>h&&okHost(h)))],r=await Promise.all(L.map(h=>share(h).catch(()=>null)));
  const i=r.findIndex(Boolean);if(i<0){for(const h of L)if(h!=='10.0.0.1'&&await open445(h))return{refus:h};return null}return {dir:r[i],via:'Wi-Fi'};
}

// « Light_M 42_20.0s_LP_20261230-231502.fit » : nuit (elle commence à midi), filtre, pose
const clean=s=>s.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'')||'_';
const day=d=>{const x=new Date(d-432e5);return`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
function where(dir,name,mtime){
  const sub=/_sub$/i.test(dir),target=clean(dir.replace(/_sub$/i,'')),m=name.match(/_(\d+(?:\.\d+)?)s_(?:([A-Za-z][A-Za-z0-9-]*)_)?(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/);
  const t=m?new Date(+m[3],m[4]-1,+m[5],+m[6],+m[7],+m[8]):new Date(mtime),night=day(+t);
  return{target,night,rel:path.join(target,[night,m?.[2]?.toUpperCase(),m&&+m[1]+'s'].filter(Boolean).join(' '),sub||/^light_/i.test(name)?'lights':'stack',clean(name))};
}
async function pool(n,L,f){let i=0;await Promise.all(Array.from({length:Math.min(n,L.length)},async()=>{while(i<L.length)await f(L[i++])}))}
async function scan(src,dest){
  const out=[],walk=async(d,top,deep)=>{for(const e of await fp.readdir(d,{withFileTypes:true})){
    if(e.name.startsWith('.'))continue;
    if(e.isDirectory()){if(deep<4)await walk(path.join(d,e.name),/_sub$/i.test(e.name)||!top?e.name:top,deep+1)}
    else if(FIT.test(e.name)&&e.isFile())out.push({from:path.join(d,e.name),dir:top||'Divers',name:e.name})}};
  await walk(src,'',0);const seen=new Set();
  await pool(8,out,async f=>{const s=await fp.stat(f.from);f.size=s.size;f.mtime=s.mtime;Object.assign(f,where(f.dir,f.name,+s.mtime));
    const h=dest&&await fp.stat(path.join(dest,f.rel)).catch(()=>null);
    // un FITS complet est un multiple de 2880 octets : sinon le Seestar est encore en train de l'écrire
    f.st=h?(h.size===f.size?'ok':'diff'):!f.size||f.size%2880?'busy':'new'});
  return out.filter(f=>!seen.has(f.rel)&&seen.add(f.rel)); // même image rangée deux fois sur le Seestar
}
const sum=L=>{const g={};for(const f of L){const t=g[f.target]??={n:f.target,nights:new Set(),total:0,ok:0,diff:0,busy:0,fresh:0,bytes:0};t.nights.add(f.night);t.total++;if(f.st==='new'){t.fresh++;t.bytes+=f.size}else t[f.st]++}
  return Object.values(g).map(t=>({...t,nights:[...t.nights].sort()})).sort((a,b)=>b.nights.at(-1).localeCompare(a.nights.at(-1))||a.n.localeCompare(b.n))};

// Copie dans un fichier provisoire, taille vérifiée, puis nom définitif : jamais de fichier tronqué, jamais d'écrasement
async function one(f,dest,ctl,tick){
  const to=path.join(dest,f.rel),tmp=to+'.part';let n=0,t;const ac=new AbortController(),stop=()=>ac.abort();ctl.signal.addEventListener('abort',stop,{once:true});
  const arm=()=>{clearTimeout(t);t=setTimeout(stop,30000)};
  try{
    await fp.mkdir(path.dirname(to),{recursive:true});arm();
    await pipeline(fs.createReadStream(f.from,{highWaterMark:1<<20}),new Transform({transform(b,_,cb){n+=b.length;tick(b.length);arm();cb(null,b)}}),fs.createWriteStream(tmp),{signal:ac.signal});
    if(n!==f.size||(await fp.stat(tmp)).size!==f.size)throw Error('taille différente');
    await fp.utimes(tmp,f.mtime,f.mtime).catch(()=>{});
    if(await fp.stat(to).then(()=>true,()=>false))throw Error('déjà présent');
    await fp.rename(tmp,to);
  }catch(e){tick(-n);await fp.rm(tmp,{force:true}).catch(()=>{});throw e}
  finally{clearTimeout(t);ctl.signal.removeEventListener('abort',stop)}
}

// pick(titre) ouvre la boîte de choix d'un dossier : la page ne peut jamais donner elle-même un chemin
function transfer({file,pick,reveal,tell}){
  let c={};try{c=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
  let list=[],src=null,busy='',msg='',err=false,job=null,res=null;
  const save=()=>{try{fs.writeFileSync(file,JSON.stringify(c))}catch(e){console.warn('transfert',e.message)}};
  const state=()=>({dest:c.dest||'',host:c.host||'',src:src?.dir||'',via:src?.via||'',busy,msg,err,targets:sum(list),job:job&&{done:job.done,total:job.total,files:job.files,count:job.count,name:job.name,left:job.left()},res});
  const say=(m='',e=false)=>{msg=m;err=e;tell(state())};
  const overlap=(a,b)=>{const r=path.relative(a,b);return!r||!r.startsWith('..')&&!path.isAbsolute(r)};
  async function rescan(){if(!src){list=[];return}list=await scan(src.dir,c.dest)}
  async function guard(name,f){if(busy)return state();busy=name;res=null;say();try{await f()}catch(e){console.warn('transfert',e.message);if(src&&!await within(5000,isDir(src.dir),false)){src=null;list=[];say('La liaison avec le Seestar est coupée. Vérifie qu’il est allumé, puis relance la recherche.',true)}else say(e.user||'Lecture impossible : '+e.message,true)}busy='';tell(state());return state()}
  const bad=m=>Object.assign(Error(m),{user:m});
  return{state,
    find:h=>guard('find',async()=>{h=String(h||'').trim().replace(/^(smb:)?[\\/]+/i,'').replace(/[\\/].*$/,'');if(h&&!okHost(h))throw bad('Cette adresse n’est pas valable. Exemple : 192.168.1.42');
      c.host=h;save();src=await find(h);const no=src?.refus;if(no)src=null;if(!src&&c.src&&await within(5000,isDir(c.src),false))src={dir:c.src,via:'dossier choisi'};
      if(!src&&no){list=[];msg=`${no} répond, mais ${win?'Windows':'le PC'} n’arrive pas à ouvrir ses images. Le plus simple : branche le Seestar en USB-C, puis relance la recherche.`;err=true;return}
      if(!src){list=[];msg='Seestar introuvable. Allume-le et branche-le en USB-C, ou mets-le sur le même Wi-Fi que le PC et tape son adresse IP.';err=true;return}await rescan()}),
    source:()=>guard('pick',async()=>{const d=await pick('Dossier MyWorks du Seestar');if(!d)return;const w=await works(d)||d;if(c.dest&&(overlap(w,c.dest)||overlap(c.dest,w)))throw bad('Ce dossier contient ton dossier de rangement. Choisis celui du Seestar.');c.src=w;save();src={dir:w,via:'dossier choisi'};await rescan()}),
    dest:()=>guard('pick',async()=>{const d=await pick('Dossier où ranger les images');if(!d)return;if(src&&(overlap(src.dir,d)||overlap(d,src.dir)))throw bad('Choisis un dossier du PC, pas celui du Seestar.');c.dest=d;save();await rescan()}),
    scan:()=>guard('scan',rescan),
    reveal:()=>{if(c.dest)reveal(c.dest);return state()},
    stop:()=>{job?.ctl.abort();return state()},
    start:names=>guard('copy',async()=>{
      if(!src||!c.dest)return;if(!await isDir(c.dest))throw bad('Le dossier de rangement n’existe plus. Choisis-en un autre.');
      await rescan();const want=new Set(Array.isArray(names)?names.map(String):[]),L=list.filter(f=>f.st==='new'&&want.has(f.target)).sort((a,b)=>a.rel.localeCompare(b.rel));if(!L.length){msg='Rien de nouveau à copier.';return}
      const total=L.reduce((a,f)=>a+f.size,0),d=await fp.statfs(c.dest).catch(()=>null);if(d&&d.bavail*d.bsize<total+2e8)throw bad(`Pas assez de place sur le disque : il faut ${(total/1e9).toFixed(1).replace('.',',')} Go.`);
      const t0=Date.now(),ctl=new AbortController();job={done:0,total,files:0,count:L.length,name:'',ctl,left(){const s=(Date.now()-t0)/1000;return s>4&&this.done?Math.round((total-this.done)*s/this.done):null}};
      let last=0,ko=0,lost=false;const tick=n=>{job.done+=n;if(Date.now()-last>300){last=Date.now();tell(state())}};
      try{await pool(2,L,async f=>{if(ctl.signal.aborted||lost)return;job.name=f.rel;
        for(let k=0;k<3;k++)try{await one(f,c.dest,ctl,tick);f.st='ok';job.files++;return}catch(e){if(ctl.signal.aborted)return;
          if(e.code==='ENOSPC')throw bad('Le disque du PC est plein. Les images déjà copiées sont bonnes.');
          if(!await within(8000,isDir(src.dir),false)){lost=true;return}await new Promise(r=>setTimeout(r,500*(k+1)))}
        ko++;console.warn('transfert raté',f.name)})}finally{res={files:job.files,ko,stopped:ctl.signal.aborted};job=null}
      if(lost){src=null;list=[];throw bad(`Liaison perdue après ${res.files} images copiées. Relance la recherche : la copie reprendra où elle s’est arrêtée.`)}
      await rescan()})};
}
module.exports={transfer,where,scan,sum,works};
