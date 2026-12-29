// Mises à jour : lit la dernière version sur GitHub, télécharge l'installateur, vérifie son empreinte puis installe par-dessus.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),{spawn}=require('child_process');
const INFO='https://raw.githubusercontent.com/ValentinBugeia/AstroWeather/main/installateurs/version.json';
const FILE='https://media.githubusercontent.com/media/ValentinBugeia/AstroWeather/main/installateurs/';
const newer=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];return false};
const kind=()=>process.platform==='win32'?'win':process.env.APPIMAGE?'appimage':process.execPath.startsWith('/opt/')?'deb':null;
// app : version, dossier de données ; tell(état) prévient la page ; quit() ferme ; relaunch(exe) rouvre
function updater({version,dir,tell,quit,relaunch,quiet}){
  const work=path.join(dir,'maj'),memo=path.join(dir,'maj.json');let st={s:'',v:null},file=null,busy=false,want=false; // want : demandé par le bouton, donc installer dès que c'est prêt
  const set=(s,v=st.v)=>{st={s,v};tell(st)},tried=()=>{try{return JSON.parse(fs.readFileSync(memo,'utf8'))}catch{return{}}};
  try{fs.rmSync(work,{recursive:true,force:true})}catch{}
  async function check(now){
    const k=kind();if(!k)return st;if(now){if(file)return install();want=true}
    if(busy||file)return st;busy=true;
    try{
      const r=await fetch(INFO,{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('version '+r.status);
      const j=await r.json(),f=j.files?.[k];
      if(!/^\d+\.\d+\.\d+$/.test(j.version)||!/^AstroWeather-[\w.-]+$/.test(f?.name)||!/^[0-9a-f]{64}$/.test(f?.sha256))throw Error('version illisible');
      if(!newer(j.version,version)){set('latest',null);return st}
      set('loading',j.version);
      const d=await fetch(FILE+f.name,{signal:AbortSignal.timeout(1800000)});if(!d.ok)throw Error('fichier '+d.status);
      fs.mkdirSync(work,{recursive:true});const to=path.join(work,f.name),h=crypto.createHash('sha256'),o=fs.createWriteStream(to);
      for await(const c of d.body){h.update(c);if(!o.write(c))await new Promise(r=>o.once('drain',r))}
      await new Promise((a,b)=>o.end(e=>e?b(e):a()));
      if(h.digest('hex')!==f.sha256){fs.rmSync(to,{force:true});throw Error('empreinte différente')}
      file=to;set('ready');
      // Une seule tentative automatique par version ; le .deb demande le mot de passe, donc toujours par le bouton
      if(want||(k!=='deb'&&quiet()&&tried().v!==j.version))install();
    }catch(e){console.warn('mise à jour',e.message);set('error',null)}finally{busy=want=false}
    return st;
  }
  function install(){
    if(!file||st.s==='install')return st;const k=kind();
    try{fs.writeFileSync(memo,JSON.stringify({v:st.v,hidden:quiet()==='hidden'}))}catch{}
    set('install');
    try{
      if(k==='win'){const c=spawn(file,['/S','--updated','--force-run'],{detached:true,stdio:'ignore'});c.once('error',()=>set('failed'));c.once('spawn',()=>{c.unref();quit()})}
      else if(k==='appimage'){const to=process.env.APPIMAGE,t=to+'.maj';fs.copyFileSync(file,t);fs.chmodSync(t,0o755);fs.renameSync(t,to);relaunch(to)}
      else{const c=spawn('pkexec',['dpkg','-i',file],{stdio:'ignore'});c.once('error',()=>set('failed'));c.once('exit',n=>n===0?relaunch(process.execPath):set('failed'))}
    }catch(e){console.warn('mise à jour',e.message);set('failed')}
    return st;
  }
  // Réouverture après une mise à jour faite en arrière-plan : la fenêtre reste cachée
  const t=tried(),hidden=t.v===version&&t.hidden;if(t.v===version)try{fs.rmSync(memo,{force:true})}catch{}
  return{check,install,state:()=>st,hidden};
}
module.exports={updater,newer};
