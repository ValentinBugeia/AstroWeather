const {app,BrowserWindow,Tray,Menu,Notification,ipcMain,shell,powerMonitor}=require('electron');
const path=require('path'),fs=require('fs');
let win,tray,quitting=false,state='Chargement…';
app.setAppUserModelId('fr.meteo.astrophoto');
if(!app.requestSingleInstanceLock())app.quit();
else{
const show=()=>{if(!win)return;if(win.isMinimized())win.restore();win.show();win.focus()};
app.on('second-instance',(e,argv)=>{if(!argv.includes('--hidden'))show()});
app.on('activate',show);app.on('before-quit',()=>quitting=true);app.on('window-all-closed',()=>{});

// Lancement avec la session (Windows : registre ; Linux : fichier autostart)
const desktop=path.join(app.getPath('appData'),'autostart','meteo-astrophoto.desktop');
const exe=process.env.APPIMAGE||process.execPath;
const auto={
  get(){return process.platform==='linux'?fs.existsSync(desktop):app.getLoginItemSettings({args:['--hidden']}).openAtLogin},
  set(v){if(process.platform!=='linux')return app.setLoginItemSettings({openAtLogin:v,args:['--hidden']});
    if(!v)return fs.rmSync(desktop,{force:true});
    fs.mkdirSync(path.dirname(desktop),{recursive:true});
    fs.writeFileSync(desktop,`[Desktop Entry]\nType=Application\nName=Météo astrophoto\nExec="${exe}" --hidden\nX-GNOME-Autostart-enabled=true\n`)}
};
const refresh=()=>win?.webContents.send('refresh');
function menu(){
  tray?.setToolTip(state.slice(0,120));
  tray?.setContextMenu(Menu.buildFromTemplate([
    {label:state,enabled:false},{type:'separator'},
    {label:'Ouvrir',click:show},{label:'Actualiser maintenant',click:refresh},
    {label:'Lancer au démarrage du PC',type:'checkbox',checked:auto.get(),click:i=>{auto.set(i.checked);menu()}},
    {type:'separator'},{label:'Quitter',click:()=>app.quit()}]));
}
app.whenReady().then(()=>{
  // Première ouverture du logiciel installé : lancement automatique activé, désactivable dans le menu
  const flag=path.join(app.getPath('userData'),'installe');
  if(app.isPackaged&&!fs.existsSync(flag)){try{auto.set(true);fs.writeFileSync(flag,'1')}catch(e){console.error(e)}}
  Menu.setApplicationMenu(null);
  win=new BrowserWindow({width:1240,height:900,minWidth:380,minHeight:500,show:false,backgroundColor:'#090a18',icon:path.join(__dirname,'icon.png'),
    webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}});
  if(!process.argv.includes('--hidden'))win.once('ready-to-show',show);
  const wc=win.webContents,out=u=>{if(/^https:\/\//.test(u))shell.openExternal(u)};
  wc.setWindowOpenHandler(({url})=>{out(url);return{action:'deny'}});
  wc.on('will-navigate',(e,u)=>{e.preventDefault();out(u)});
  wc.on('render-process-gone',()=>{if(!quitting)setTimeout(()=>win.reload(),5000)});
  wc.session.setPermissionRequestHandler((w,p,cb)=>cb(false));
  win.on('close',e=>{if(!quitting){e.preventDefault();win.hide()}});
  win.loadFile(path.join(__dirname,'index.html'));
  try{tray=new Tray(path.join(__dirname,'tray.png'));tray.on('click',show)}catch(e){console.error(e)}
  menu();
  powerMonitor.on('resume',()=>setTimeout(refresh,10000));
  const mine=e=>e.senderFrame===wc.mainFrame;
  ipcMain.on('status',(e,t)=>{if(mine(e)){state=t;menu()}});
  ipcMain.on('alert',(e,title,body)=>{if(!mine(e)||!Notification.isSupported())return;const n=new Notification({title,body,icon:path.join(__dirname,'icon.png')});n.on('click',show);n.show()});
});
}
