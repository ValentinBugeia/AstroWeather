const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desk',{
  status:t=>ipcRenderer.send('status',String(t)),
  alert:(title,body)=>ipcRenderer.send('alert',String(title),String(body)),
  om:(id,lat,lon)=>ipcRenderer.invoke('om',id,lat,lon),
  qr:(name,targets)=>ipcRenderer.invoke('qr',name,targets),
  onRefresh:f=>ipcRenderer.on('refresh',()=>f())
});
