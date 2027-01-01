// Transfert des images du Seestar vers le PC. Rien n'est effacé sur le Seestar, sauf demande confirmée, image par image,
// une fois sa copie sur le PC relue et identique.
const fs=require('fs'),fp=fs.promises,{createHash}=require('crypto'),path=require('path'),net=require('net'),{execFile}=require('child_process'),{Transform}=require('stream'),{pipeline}=require('stream/promises');
const WORK='MyWorks',SHARE='EMMC Images',KIND={fit:/\.fits?$/i,jpg:/\.jpe?g$/i,both:/\.(fits?|jpe?g)$/i},FIT=KIND.fit,win=process.platform==='win32';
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

// Rangement : Astre / dossier du Seestar sous son nom / fichiers. « M 31 », « M 31_sub » et « M 31_mosaic_sub » vont dans M31
const clean=s=>s.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'')||'_';
const day=d=>{const x=new Date(d-432e5);return`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
const astre=d=>clean(d.replace(/(_mosaic|_sub)+$/i,'').trim()).replace(/^(M|NGC|IC|C|B|LDN|LBN|vdB|Abell|Sh ?2-?)[ _]*(\d)/i,(m,a,b)=>a.replace(' ','')+b);
// clé de comparaison : « M31 », « m 31 » et « M31 Andromède » désignent le même dossier déjà présent sur le PC
const key=n=>{const m=n.match(/^(M|NGC|IC|C|B|LDN|LBN|vdB|Abell|Sh ?2-?)[ _-]*0*(\d+)(?![\d.])/i);return m?(m[1].replace(/[ -]/g,'')+'-'+m[2]).toLowerCase():n.toLowerCase().replace(/[ _-]/g,'')};
function home(dir,have){const a=astre(dir);return have.find(h=>h===a)||have.find(h=>h.toLowerCase()===a.toLowerCase())||have.filter(h=>key(h)===key(a)).sort((x,y)=>x.length-y.length)[0]||a}
function nightOf(name,mtime){const m=name.match(/_(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/);return day(m?+new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6]):+mtime)}
async function pool(n,L,f){let i=0;await Promise.all(Array.from({length:Math.min(n,L.length)},async()=>{while(i<L.length)await f(L[i++])}))}
async function scan(src,dest,kind='fit'){
  const out=[],have=dest?(await fp.readdir(dest,{withFileTypes:true}).catch(()=>[])).filter(e=>e.isDirectory()).map(e=>e.name):[],walk=async(d,parts)=>{for(const e of await fp.readdir(d,{withFileTypes:true})){
    if(e.name.startsWith('.'))continue;
    if(e.isDirectory()){if(parts.length<5)await walk(path.join(d,e.name),[...parts,e.name])}
    else if(KIND[kind].test(e.name)&&e.isFile()){const target=home(parts[0]||'Divers',have);out.push({from:path.join(d,e.name),name:e.name,target,rel:path.join(target,...parts.map(clean),clean(e.name))})}}};
  await walk(src,[]);const seen=new Set();
  await pool(8,out,async f=>{const s=await fp.stat(f.from);f.size=s.size;f.mtime=s.mtime;f.night=nightOf(f.name,s.mtime);
    const h=dest&&await fp.stat(path.join(dest,f.rel)).catch(()=>null);
    // un FITS complet est un multiple de 2880 octets : sinon le Seestar est encore en train de l'écrire
    f.st=h?(h.size===f.size?'ok':'diff'):!f.size||FIT.test(f.name)&&f.size%2880?'busy':'new'});
  return out.filter(f=>!seen.has(f.rel)&&seen.add(f.rel)); // même image rangée deux fois sur le Seestar
}
const sum=L=>{const g={};for(const f of L){const t=g[f.target]??={n:f.target,nights:new Set(),total:0,ok:0,diff:0,busy:0,fresh:0,bytes:0,okBytes:0};t.nights.add(f.night);t.total++;if(f.st==='new'){t.fresh++;t.bytes+=f.size}else t[f.st]++;if(f.st==='ok')t.okBytes+=f.size}
  return Object.values(g).map(t=>({...t,nights:[...t.nights].sort()})).sort((a,b)=>b.nights.at(-1).localeCompare(a.nights.at(-1))||a.n.localeCompare(b.n))};

// Copie dans un fichier provisoire, taille vérifiée, puis nom définitif : jamais de fichier tronqué, jamais d'écrasement
const hash=async(p,signal,tick)=>{const h=createHash('sha256');let t;const ac=new AbortController(),stop=()=>ac.abort();signal.addEventListener('abort',stop,{once:true});
  try{for await(const b of fs.createReadStream(p,{highWaterMark:1<<20,signal:ac.signal})){clearTimeout(t);t=setTimeout(stop,30000);h.update(b);tick?.(b.length)}return h.digest('hex')}finally{clearTimeout(t);signal.removeEventListener('abort',stop)}};
// Efface une image du Seestar, seulement si celle du PC est un autre fichier, au contenu identique, et si l'original n'a pas bougé
async function drop(f,dest,sum,ctl){
  const to=path.join(dest,f.rel);if(await hash(to,ctl.signal)!==sum)return false;
  const[a,b]=await Promise.all([fp.stat(f.from),fp.stat(to)]);if(a.size!==f.size||+a.mtime!==+f.mtime||b.size!==f.size||a.ino&&a.ino===b.ino&&a.dev===b.dev||ctl.signal.aborted)return false;
  await fp.unlink(f.from);return true;
}
async function one(f,dest,ctl,tick){const h=createHash('sha256');
  const to=path.join(dest,f.rel),tmp=to+'.part';let n=0,t;const ac=new AbortController(),stop=()=>ac.abort();ctl.signal.addEventListener('abort',stop,{once:true});
  const arm=()=>{clearTimeout(t);t=setTimeout(stop,30000)};
  try{
    await fp.mkdir(path.dirname(to),{recursive:true});arm();
    await pipeline(fs.createReadStream(f.from,{highWaterMark:1<<20}),new Transform({transform(b,_,cb){n+=b.length;h.update(b);tick(b.length);arm();cb(null,b)}}),fs.createWriteStream(tmp,{flush:true}),{signal:ac.signal});
    if(n!==f.size||(await fp.stat(tmp)).size!==f.size)throw Error('taille différente');
    await fp.utimes(tmp,f.mtime,f.mtime).catch(()=>{});
    if(await fp.stat(to).then(()=>true,()=>false))throw Error('déjà présent');
    await fp.rename(tmp,to);return h.digest('hex');
  }catch(e){tick(-n);await fp.rm(tmp,{force:true}).catch(()=>{});throw e}
  finally{clearTimeout(t);ctl.signal.removeEventListener('abort',stop)}
}

// pick(titre) ouvre la boîte de choix d'un dossier : la page ne peut jamais donner elle-même un chemin
function transfer({file,pick,reveal,tell,confirm}){
  let c={};try{c=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
  if(!KIND[c.kind])c.kind='fit';let list=[],src=null,del=false,busy='',msg='',err=false,job=null,res=null;
  const save=()=>{try{fs.writeFileSync(file,JSON.stringify(c))}catch(e){console.warn('transfert',e.message)}};
  const canDel=()=>!!src&&path.basename(src.dir).toLowerCase()===WORK.toLowerCase();
  const state=()=>({kind:c.kind,del:del&&canDel(),canDel:canDel(),dest:c.dest||'',host:c.host||'',src:src?.dir||'',via:src?.via||'',busy,msg,err,targets:sum(list),job:job&&{done:job.done,total:job.total,files:job.files,count:job.count,name:job.name,left:job.left()},res});
  const say=(m='',e=false)=>{msg=m;err=e;tell(state())};
  const overlap=(a,b)=>{const r=path.relative(a,b);return!r||!r.startsWith('..')&&!path.isAbsolute(r)};
  async function rescan(){if(!src){list=[];return}list=await scan(src.dir,c.dest,c.kind)}
  async function guard(name,f){if(busy)return state();busy=name;res=null;say();try{await f()}catch(e){console.warn('transfert',e.message);if(src&&!await within(5000,isDir(src.dir),false)){src=null;list=[];say('La liaison avec le Seestar est coupée. Vérifie qu’il est allumé, puis relance la recherche.',true)}else say(e.user||'Lecture impossible : '+e.message,true)}busy='';tell(state());return state()}
  const bad=m=>Object.assign(Error(m),{user:m});
  return{state,
    find:h=>guard('find',async()=>{h=String(h||'').trim().replace(/^(smb:)?[\\/]+/i,'').replace(/[\\/].*$/,'');if(h&&!okHost(h))throw bad('Cette adresse n’est pas valable. Exemple : 192.168.1.42');
      c.host=h;save();src=await find(h);const no=src?.refus;if(no)src=null;if(!src&&c.src&&await within(5000,isDir(c.src),false))src={dir:c.src,via:'dossier choisi'};
      if(!src&&no){list=[];msg=`${no} répond, mais ${win?'Windows':'le PC'} n’arrive pas à ouvrir ses images. Le plus simple : branche le Seestar en USB-C, puis relance la recherche.`;err=true;return}
      if(!src){list=[];msg='Seestar introuvable. Allume-le et branche-le en USB-C, ou mets-le sur le même Wi-Fi que le PC et tape son adresse IP.';err=true;return}await rescan()}),
    source:()=>guard('pick',async()=>{const d=await pick('Dossier MyWorks du Seestar');if(!d)return;const w=await works(d)||d;if(c.dest&&(overlap(w,c.dest)||overlap(c.dest,w)))throw bad('Ce dossier contient ton dossier de rangement. Choisis celui du Seestar.');c.src=w;save();src={dir:w,via:'dossier choisi'};await rescan()}),
    dest:()=>guard('pick',async()=>{const d=await pick('Dossier où ranger les images');if(!d)return;if(d.split(/[\\/]/).some(x=>[WORK,SHARE].some(y=>y.toLowerCase()===x.toLowerCase()))||src&&(overlap(src.dir,d)||overlap(d,src.dir)))throw bad('Choisis un dossier du PC, pas celui du Seestar.');c.dest=d;save();await rescan()}),
    scan:()=>guard('scan',rescan),
    kind:k=>guard('scan',async()=>{if(!Object.hasOwn(KIND,k))return;c.kind=k;save();await rescan()}),
    del:v=>{if(!busy){del=v===true;tell(state())}return state()},
    reveal:()=>{if(c.dest)reveal(c.dest);return state()},
    stop:()=>{job?.ctl.abort();return state()},
    start:names=>guard('copy',async()=>{
      if(!src||!c.dest)return;if(!await isDir(c.dest))throw bad('Le dossier de rangement n’existe plus. Choisis-en un autre.');
      await rescan();const want=new Set(Array.isArray(names)?names.map(String):[]),rm=del&&canDel(),L=list.filter(f=>(f.st==='new'||rm&&f.st==='ok')&&want.has(f.target)).sort((a,b)=>a.rel.localeCompare(b.rel));if(!L.length){msg='Rien de nouveau à copier.';return}
      const total=L.reduce((a,f)=>a+f.size,0),need=L.reduce((a,f)=>a+(f.st==='new'?f.size:0),0),d=await fp.statfs(c.dest).catch(()=>null);if(d&&d.bavail*d.bsize<need+2e8)throw bad(`Pas assez de place sur le disque : il faut ${(need/1e9).toFixed(1).replace('.',',')} Go.`);
      if(rm&&!await confirm(L.length)){msg='Annulé : rien n’a été copié ni supprimé.';return}
      const t0=Date.now(),ctl=new AbortController();job={done:0,total,files:0,count:L.length,name:'',ctl,left(){const s=(Date.now()-t0)/1000;return s>4&&this.done?Math.round((total-this.done)*s/this.done):null}};
      let last=0,ko=0,lost=false,gone=0,kept=0,copied=0;const tick=n=>{job.done+=n;if(Date.now()-last>300){last=Date.now();tell(state())}};
      try{await pool(2,L,async f=>{if(ctl.signal.aborted||lost)return;job.name=f.rel;
        let sum=null;for(let k=0;k<3;k++)try{
          if(f.st==='new'){sum=await one(f,c.dest,ctl,tick);f.st='ok';copied++}
          if(!rm){job.files++;return}
          if(!sum){let n=0;try{sum=await hash(f.from,ctl.signal,b=>{n+=b;tick(b)})}catch(e){tick(-n);throw e}}
          if(await drop(f,c.dest,sum,ctl))gone++;else if(!ctl.signal.aborted)kept++;job.files++;return}catch(e){if(ctl.signal.aborted)return;
          if(e.code==='ENOSPC')throw bad('Le disque du PC est plein. Les images déjà copiées sont bonnes.');
          if(!await within(8000,isDir(src.dir),false)){lost=true;return}await new Promise(r=>setTimeout(r,500*(k+1)))}
        if(f.st==='ok')kept++;else ko++;console.warn('transfert raté',f.name)})}finally{res={files:copied,ko,rm,gone,kept,stopped:ctl.signal.aborted};job=null}
      if(lost){src=null;list=[];throw bad(`Liaison perdue après ${res.files} images copiées. Relance la recherche : la copie reprendra où elle s’est arrêtée.`)}
      await rescan()})};
}
module.exports={transfer,home,scan,sum,works};
