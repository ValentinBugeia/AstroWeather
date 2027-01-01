const {app,dialog,BrowserWindow,Tray,Menu,Notification,ipcMain,shell,powerMonitor,net}=require('electron');
const path=require('path'),fs=require('fs');
let win,tray,quitting=false,state='Chargement…';
app.setAppUserModelId('fr.meteo.astrophoto'); // identifiant interne inchangé : l'installateur remplace l'ancienne version
const exe=process.env.APPIMAGE||process.execPath,me={v:app.getVersion(),exe};
if(!app.requestSingleInstanceLock(me))app.quit();
else{
const show=()=>{if(!win)return;if(win.isMinimized())win.restore();win.show();win.focus()};
app.on('second-instance',(e,argv,dir,o)=>{
  // Mise à jour installée pendant que l'ancienne version tournait : la nouvelle prend sa place
  if(typeof o?.v==='string'&&o.v!==me.v&&path.isAbsolute(o.exe||'')&&fs.existsSync(o.exe)){app.relaunch({execPath:o.exe,args:argv.includes('--no-sandbox')?['--no-sandbox']:[]});return app.quit()}
  if(!argv.includes('--hidden'))show()});
app.on('activate',show);app.on('before-quit',()=>quitting=true);app.on('window-all-closed',()=>{});

// Lancement avec la session (Windows : registre ; Linux : fichier autostart)
const desktop=path.join(app.getPath('appData'),'autostart','astroweather.desktop');
const auto={
  get(){return process.platform==='linux'?fs.existsSync(desktop):app.getLoginItemSettings({args:['--hidden']}).openAtLogin},
  set(v){if(process.platform!=='linux')return app.setLoginItemSettings({openAtLogin:v,args:['--hidden']});
    if(!v)return fs.rmSync(desktop,{force:true});
    fs.mkdirSync(path.dirname(desktop),{recursive:true});
    fs.writeFileSync(desktop,`[Desktop Entry]\nType=Application\nName=AstroWeather\nExec="${exe}" --hidden\nX-GNOME-Autostart-enabled=true\n`)}
};
// Ancien nom du logiciel (Meteo Astrophoto, jusqu'à la 1.1.2) : reprise du lieu, des réglages et des plans
function takeOver(){
  const old=path.join(app.getPath('appData'),'Meteo Astrophoto'),now=app.getPath('userData'),od=path.join(path.dirname(desktop),'meteo-astrophoto.desktop');
  if(!app.isPackaged||fs.existsSync(path.join(now,'installe'))||!fs.existsSync(path.join(old,'installe')))return;
  let ok=true;for(const d of['Local Storage','photos'])try{if(fs.existsSync(path.join(old,d)))fs.cpSync(path.join(old,d),path.join(now,d),{recursive:true,filter:f=>path.basename(f)!=='LOCK'})}catch(e){ok=false;console.error(e)}
  try{const on=process.platform==='linux'?fs.existsSync(od):app.getLoginItemSettings().launchItems.some(i=>/meteo.?astrophoto/i.test(i.name+i.path)&&i.enabled);
    auto.set(on);fs.rmSync(od,{force:true});fs.writeFileSync(path.join(now,'installe'),'1')}catch(e){ok=false;console.error(e)}
  if(ok)try{fs.rmSync(old,{recursive:true,force:true});if(process.platform==='win32'&&process.env.LOCALAPPDATA)fs.rmSync(path.join(process.env.LOCALAPPDATA,'meteo-astrophoto-updater'),{recursive:true,force:true})}catch(e){console.error(e)} // plus rien de l'ancien nom sur le PC
}
const refresh=()=>win?.webContents.send('refresh');
function menu(){
  tray?.setToolTip(state.slice(0,120));
  tray?.setContextMenu(Menu.buildFromTemplate([
    {label:'AstroWeather '+me.v,enabled:false},{label:state,enabled:false},{type:'separator'},
    {label:'Ouvrir',click:show},{label:'Actualiser maintenant',click:refresh},{label:'Mettre à jour AstroWeather',visible:app.isPackaged,click:()=>{show();win.webContents.send('up-click')}},
    {label:'Lancer au démarrage du PC',type:'checkbox',checked:auto.get(),click:i=>{auto.set(i.checked);menu()}},
    {type:'separator'},{label:'Quitter',click:()=>app.quit()}]));
}
app.whenReady().then(()=>{
  takeOver();
  // Première ouverture du logiciel installé : lancement automatique activé, désactivable dans le menu
  const flag=path.join(app.getPath('userData'),'installe');
  if(app.isPackaged&&!fs.existsSync(flag)){try{auto.set(true);fs.writeFileSync(flag,'1')}catch(e){console.error(e)}}
  Menu.setApplicationMenu(null);
  win=new BrowserWindow({width:1240,height:900,minWidth:380,minHeight:500,show:false,backgroundColor:'#090a18',icon:path.join(__dirname,'icon.png'),
    webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}});
  const born=Date.now(),up=require('./update.js').updater({version:me.v,dir:app.getPath('userData'),tell:s=>win.webContents.send('up',s),quit:()=>app.quit(),
    relaunch:exe=>{app.relaunch({execPath:exe,args:process.argv.includes('--no-sandbox')?['--no-sandbox']:[]});app.quit()},
    quiet:()=>!win.isVisible()?'hidden':Date.now()-born<180000?'start':''}); // installation sans clic : fenêtre cachée ou logiciel tout juste ouvert
  if(!process.argv.includes('--hidden')&&!up.hidden)win.once('ready-to-show',show);
  if(app.isPackaged){setTimeout(()=>up.check(),8000);setInterval(()=>up.check(),6*36e5)}
  const wc=win.webContents,out=u=>{if(/^https:\/\//.test(u))shell.openExternal(u)};
  wc.setWindowOpenHandler(({url})=>{out(url);return{action:'deny'}});
  wc.on('will-navigate',(e,u)=>{e.preventDefault();out(u)});
  wc.on('render-process-gone',()=>{if(!quitting)setTimeout(()=>win.reload(),5000)});
  // OpenStreetMap demande une identification claire du logiciel
  wc.session.webRequest.onBeforeSendHeaders({urls:['https://tile.openstreetmap.org/*']},(d,cb)=>cb({requestHeaders:{...d.requestHeaders,'User-Agent':'AstroWeather/'+me.v}}));
  wc.session.setPermissionRequestHandler((w,p,cb)=>cb(false));
  win.on('close',e=>{if(!quitting){e.preventDefault();win.hide()}});
  try{tray=new Tray(path.join(__dirname,'tray.png'));tray.on('click',show)}catch(e){console.error(e)}
  menu();
  powerMonitor.on('resume',()=>setTimeout(refresh,10000));
  const mine=e=>e.senderFrame===wc.mainFrame;
  // Réseau de Node (connexions parallèles, plus rapide) ; réseau du système en secours, proxy compris
  const direct=globalThis.fetch;let viaSystem=false;
  globalThis.fetch=async(u,o)=>{if(!viaSystem)try{return await direct(u,o)}catch(e){if(e.name!=='TypeError')throw e;viaSystem=true}return net.fetch(String(u),o)};
  const om=require('./om.js');
  ipcMain.handle('om',(e,id,lat,lon)=>{if(!mine(e)||!om.DIR[id]||!(Math.abs(lat)<=90&&Math.abs(lon)<=180))return null;return om.forecast(id,lat,lon).catch(x=>{console.warn('modèle',id,x.message);return null})});
  ipcMain.handle('qr',(e,name,targets)=>mine(e)?require('./plan.js').qr(name,targets).catch(x=>{console.warn('QR',x.message);return null}):null);
  ipcMain.handle('photo',(e,...a)=>mine(e)?require('./photo.js').photo(path.join(app.getPath('userData'),'photos'),...a).catch(x=>{console.warn('photo',x.message);return null}):null);
  ipcMain.handle('orbits',(e,near)=>mine(e)?require('./sat.js').orbits(app.getPath('userData'),near).catch(x=>{console.warn('orbites',x.message);return null}):null);
  ipcMain.handle('up',(e,a)=>mine(e)?a==='update'?up.check(true):a==='install'?up.install():up.state():null);
  // Transfert du Seestar : les dossiers ne se choisissent que dans la boîte du système
  const tr=require('./copy.js').transfer({file:path.join(app.getPath('userData'),'transfert.json'),tell:s=>win.webContents.send('tr',s),reveal:d=>shell.openPath(d),
    pick:async title=>{const r=await dialog.showOpenDialog(win,{title,properties:['openDirectory','createDirectory']});return r.canceled?null:r.filePaths[0]},
    confirm:async n=>(await dialog.showMessageBox(win,{type:'warning',title:'Supprimer du Seestar',message:`Supprimer ${n} image${n>1?'s':''} du Seestar ?`,detail:'Chaque image est d’abord copiée sur le PC, puis comparée à l’original. Elle n’est effacée du Seestar que si les deux sont identiques. C’est définitif.',buttons:['Annuler','Copier puis supprimer'],defaultId:0,cancelId:0,noLink:true})).response===1});
  ipcMain.handle('tr',(e,a,v)=>mine(e)&&['state','find','source','dest','scan','reveal','kind','del','start','stop'].includes(a)?tr[a](v):null);
  ipcMain.on('status',(e,t)=>{if(mine(e)){state=t;menu()}});
  ipcMain.on('alert',(e,title,body)=>{if(!mine(e)||!Notification.isSupported())return;const n=new Notification({title,body,icon:path.join(__dirname,'icon.png')});n.on('click',show);n.show()});
  win.loadFile(path.join(__dirname,'index.html'));
});
}
