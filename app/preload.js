const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desk',{
  status:t=>ipcRenderer.send('status',String(t)),
  alert:(title,body)=>ipcRenderer.send('alert',String(title),String(body)),
  om:(id,lat,lon)=>ipcRenderer.invoke('om',id,lat,lon),
  qr:(name,targets)=>ipcRenderer.invoke('qr',name,targets),
  photo:(sky,ra,dec,fov)=>ipcRenderer.invoke('photo',sky,ra,dec,fov),
  orbits:near=>ipcRenderer.invoke('orbits',near),
  up:a=>ipcRenderer.invoke('up',a),
  onUp:f=>ipcRenderer.on('up',(e,s)=>f(s)),
  onUpClick:f=>ipcRenderer.on('up-click',()=>f()),
  tr:(a,v)=>ipcRenderer.invoke('tr',a,v),
  onTr:f=>ipcRenderer.on('tr',(e,s)=>f(s)),
  onRefresh:f=>ipcRenderer.on('refresh',()=>f())
});
